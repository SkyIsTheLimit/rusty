import { errorMessage } from "./files";
import {
  RESULT_BYTES,
  type SearchMessage,
  type SearchSpec,
  type DraftChunk,
  type SearchState,
} from "./search-types";
const MB = 1_000_000;
// Chrome calibration (bench:editor): 17 initial Wasm pages, 1.05 MB V8
// heap capacity and 0.78 MB embedder heap. Round their sum up to 3 MB.
const BASE_BYTES = 3 * MB;
const FIXED_BYTES = BASE_BYTES + RESULT_BYTES;
const MAX_CHUNK = 256 * 1024,
  MIN_CHUNK = 4096;
const BUFFER_FACTOR = 16; // JS strings, structured clones, decoder and Wasm copies
export const emptySearch: SearchState = {
  phase: "idle",
  queryId: 0,
  hits: [],
  total: 0,
  skipped: 0,
  needed: 0,
};
const createSearchWorker = () =>
  new Worker(new URL("./scan.worker.ts", import.meta.url), {
    type: "module",
    name: "rusty-search",
  });
type Job = {
  session: string;
  spec: SearchSpec;
  state: SearchState;
  notify: (s: SearchState) => void;
  read: (path: string, offset: number, limit: number) => DraftChunk | null;
  worker?: Worker;
  reserved: number;
};
export class SearchScheduler {
  private jobs = new Map<string, Job>();
  private listeners = new Set<() => void>();
  private nextId = 0;
  private visible = "";
  private memory = { budget: 100 * MB, reserved: 0 };
  snapshot = () => this.memory;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  private usage(reserved: number) {
    this.memory = { ...this.memory, reserved };
    this.listeners.forEach((f) => f());
  }
  setBudget(mb: number) {
    if (!Number.isSafeInteger(mb) || mb < 1 || !Number.isSafeInteger(mb * MB))
      throw new Error("Enter a positive whole number of MB.");
    this.memory = { ...this.memory, budget: mb * MB };
    this.usage(this.memory.reserved);
    this.drain();
  }
  setVisible(path: string) {
    this.visible = path;
    this.drain();
  }
  start(
    session: string,
    spec: SearchSpec,
    read: Job["read"],
    notify: Job["notify"],
  ) {
    const old = this.jobs.get(session);
    if (old) this.release(old);
    const job: Job = {
      session,
      spec,
      read,
      notify,
      state: { ...emptySearch, phase: "queued", queryId: ++this.nextId },
      reserved: 0,
    };
    this.jobs.set(session, job);
    this.drain();
    return () => {
      if (this.jobs.get(session) === job) {
        this.release(job);
        this.drain();
      }
    };
  }
  private release(job: Job) {
    this.jobs.delete(job.session);
    job.worker?.terminate();
    if (job.reserved) this.usage(this.memory.reserved - job.reserved);
  }
  private finish(job: Job, state: Partial<SearchState>) {
    this.release(job);
    job.notify({ ...job.state, ...state });
  }
  private drain() {
    const queued = [...this.jobs.values()].filter((job) => !job.worker);
    // Stable sort retains FIFO among equally urgent requests.
    queued.sort(
      (a, b) =>
        Number(b.spec.file?.path === this.visible) -
        Number(a.spec.file?.path === this.visible),
    );
    for (const job of queued) {
      const preferred =
        job.spec.draftLength === undefined
          ? MAX_CHUNK
          : Math.max(MIN_CHUNK, Math.min(MAX_CHUNK, job.spec.draftLength * 4));
      const chunk = Math.min(
        preferred,
        Math.floor((this.memory.budget - FIXED_BYTES) / BUFFER_FACTOR),
      );
      if (chunk < MIN_CHUNK) {
        this.finish(job, {
          phase: "error",
          error:
            "This search needs at least " +
            Math.ceil((FIXED_BYTES + BUFFER_FACTOR * MIN_CHUNK) / MB) +
            " MB. Increase the Search memory budget.",
        });
        continue;
      }
      const needed = FIXED_BYTES + chunk * BUFFER_FACTOR;
      if (job.state.needed !== needed) {
        job.state = { ...job.state, needed };
        job.notify(job.state);
      }
      if (needed + this.memory.reserved > this.memory.budget) continue;
      job.reserved = needed;
      this.usage(this.memory.reserved + needed);
      try {
        const worker = createSearchWorker();
        job.worker = worker;
        job.state = { ...job.state, phase: "running" };
        job.notify(job.state);
        const fail = (message: string) => {
          if (this.jobs.get(job.session) === job) {
            this.finish(job, { phase: "error", error: message });
            this.drain();
          }
        };
        worker.onerror = (e) => fail(e.message || "Search worker failed.");
        worker.addEventListener("messageerror", () =>
          fail("Search worker sent an unreadable reply."),
        );
        worker.onmessage = ({ data }: MessageEvent<SearchMessage>) => {
          if (
            this.jobs.get(job.session) !== job ||
            data.queryId !== job.state.queryId
          )
            return;
          if (data.kind === "draft") {
            try {
              worker.postMessage({
                kind: "chunk",
                value: job.read(data.path, data.offset, Math.floor(chunk / 4)),
              });
            } catch (error) {
              fail(errorMessage(error, "Cannot read draft."));
            }
          } else if (data.kind === "batch") {
            job.state = {
              ...job.state,
              hits: [...job.state.hits, ...data.hits],
            };
            job.notify(job.state);
          } else if (data.kind === "error") fail(data.message);
          else {
            this.finish(job, {
              phase: "done",
              total: data.total,
              skipped: data.skipped,
            });
            this.drain();
          }
        };
        worker.postMessage({
          ...job.spec,
          kind: "start",
          queryId: job.state.queryId,
          chunk,
        });
      } catch (error) {
        this.finish(job, {
          phase: "error",
          error: errorMessage(error, "Cannot start search worker."),
        });
      }
    }
  }
}
