import init, { FileSearch } from "./generated/file_search.js";
import { benchmark, searchBytes } from "./byte-search";
import {
  MAX_FILE_BYTES,
  MAX_QUERY_BYTES,
  type Reply,
  type Request,
} from "./protocol";

const worker = self as DedicatedWorkerGlobalScope;
let engineReady: Promise<unknown> | undefined;
let loadingId = 0;
let active: { id: number; bytes: Uint8Array; engine: FileSearch } | undefined;

function validateUtf8(bytes: Uint8Array) {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const chunkSize = 1024 * 1024;
  try {
    for (let i = 0; i < bytes.length; i += chunkSize) {
      decoder.decode(bytes.subarray(i, i + chunkSize), { stream: true });
    }
    decoder.decode(); // Reject an incomplete trailing sequence too.
  } catch {
    throw new Error("This file is not valid UTF-8.");
  }
}

async function load(file: File, id: number) {
  loadingId = id;
  active?.engine.free();
  active = undefined;
  if (file.size > MAX_FILE_BYTES)
    throw new Error("Choose a file no larger than 64 MiB.");

  const readStart = performance.now();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const readMs = performance.now() - readStart;
  if (id !== loadingId) return;

  const validateStart = performance.now();
  validateUtf8(bytes);
  const validateMs = performance.now() - validateStart;

  const reused = !!engineReady;
  const initStart = performance.now();
  engineReady ??= init().catch((error) => {
    engineReady = undefined;
    throw error;
  });
  await engineReady;
  if (id !== loadingId) return;
  const initMs = reused ? 0 : performance.now() - initStart;

  const copyStart = performance.now();
  const engine = new FileSearch(bytes);
  const copyMs = performance.now() - copyStart;
  active = { id, bytes, engine };
  post({ kind: "loaded", id, readMs, validateMs, initMs, copyMs });
}

function search({ id, fileId, query }: Extract<Request, { kind: "search" }>) {
  if (active?.id !== fileId) return;
  const { bytes, engine } = active;
  const needle = new TextEncoder().encode(query);
  if (needle.length === 0 || needle.length > MAX_QUERY_BYTES) {
    throw new Error("Enter a search term between 1 and 4,096 UTF-8 bytes.");
  }

  const samples = bytes.length > 16 * 1024 * 1024 ? 3 : 7;
  const result = benchmark(
    () => searchBytes(bytes, needle),
    () => engine.search(needle),
    samples,
  );
  post({ kind: "found", id, fileId, ...result });
}

function post(reply: Reply) {
  worker.postMessage(reply);
}

worker.addEventListener("message", async ({ data }: MessageEvent<Request>) => {
  try {
    if (data.kind === "load") await load(data.file, data.id);
    else search(data);
  } catch (error) {
    post({
      kind: "error",
      id: data.id,
      operation: data.kind,
      message:
        error instanceof Error
          ? error.message
          : "The worker could not finish this operation.",
    });
  }
});
