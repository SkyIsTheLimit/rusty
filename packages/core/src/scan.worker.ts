import init, { Matcher, path_matches } from "./generated/file_search.js";
import { children, stampOf, errorMessage, type FileEntry } from "./files";
import {
  DISPLAY_LIMIT,
  RESULT_BYTES,
  type SearchCommand,
  type DraftChunk,
  type SearchHit,
  type SearchMessage,
} from "./search-types";
let deliver: ((value: DraftChunk | null) => void) | undefined;
self.onmessage = ({
  data,
}: MessageEvent<
  SearchCommand | { kind: "chunk"; value: DraftChunk | null }
>) => {
  if (data.kind === "chunk") {
    deliver?.(data.value);
    return;
  }
  void search(data).catch((error) =>
    self.postMessage({
      kind: "error",
      queryId: data.queryId,
      message: errorMessage(error, "Search failed."),
    }),
  );
};
async function search(job: SearchCommand) {
  const wasm = await init();
  const send = (msg: SearchMessage) => self.postMessage(msg);
  let total = 0,
    shown = 0,
    skipped = 0,
    resultBytes = 0;
  function draft(path: string, offset: number): Promise<DraftChunk | null> {
    return new Promise((resolve) => {
      deliver = resolve;
      send({ kind: "draft", queryId: job.queryId, path, offset });
    });
  }
  function publish(hits: SearchHit[]) {
    if (!hits.length) return;
    // Keep a byte allowance for both the worker batch and its UI copy.
    const fits: SearchHit[] = [];
    for (const hit of hits) {
      const bytes =
        256 +
        2 *
          (hit.entry.path.length +
            hit.entry.name.length +
            (hit.detail?.length ?? 0));
      if (resultBytes + bytes > RESULT_BYTES / 2) break;
      resultBytes += bytes;
      fits.push(hit);
    }
    if (!fits.length) return;
    shown += fits.length;
    send({ kind: "batch", queryId: job.queryId, hits: fits });
  }
  const lowerQuery = job.query.toLowerCase();
  async function scan(entry: FileEntry, openFile: boolean) {
    if (job.mode === "files") {
      if (path_matches(entry.path, lowerQuery)) {
        total++;
        if (shown < DISPLAY_LIMIT) publish([{ entry }]);
      }
      return;
    }
    const matcher = new Matcher(job.query);
    try {
      let part = openFile ? await draft(entry.path, 0) : null;
      let offset = 0;
      let count = 0;
      const hits: SearchHit[] = [];
      const version = part
        ? { revision: part.revision, documentId: part.documentId }
        : {};
      let previousTail = "",
        consumed = 0;
      function feed(
        text: string,
        source: Pick<SearchHit, "documentId" | "revision" | "stamp">,
      ) {
        const positions = matcher.scan(
          text,
          DISPLAY_LIMIT - shown - hits.length,
        );
        count += positions[0];
        const preview = previousTail + text;
        for (let i = 1; i < positions.length; i += 2) {
          const index = positions[i] - consumed + previousTail.length;
          const before = preview.slice(Math.max(0, index - 20), index);
          const after = preview.slice(index, index + 80);
          const detail = (
            before.slice(before.lastIndexOf("\n") + 1) + after.split("\n", 1)[0]
          ).trim();
          hits.push({
            entry,
            detail,
            ...source,
            from: positions[i],
            to: positions[i] + job.query.length,
            line: positions[i + 1],
          });
        }
        consumed += text.length;
        previousTail = preview.slice(-(job.query.length + 20));
      }
      if (part) {
        if (
          job.file &&
          (job.revision !== part.revision || job.documentId !== part.documentId)
        )
          throw new Error("The draft changed.");
        for (;;) {
          if (
            part.revision !== version.revision ||
            part.documentId !== version.documentId
          )
            throw new Error("Draft changed.");
          feed(part.text, version);
          // A draft is already valid text. Its first matches can be displayed immediately.
          publish(hits.splice(0));
          if (part.done) break;
          offset += part.text.length;
          part = await draft(entry.path, offset);
          if (!part) throw new Error("Draft closed.");
        }
      } else {
        if (openFile) throw new Error("Draft closed.");
        const file = await entry.handle.getFile();
        const source = { stamp: stampOf(file) };
        const decoder = new TextDecoder("utf-8", { fatal: true });
        let carry = "";
        for (let at = 0; at < file.size; at += job.chunk) {
          const end = Math.min(file.size, at + job.chunk);
          const bytes = await file.slice(at, end).arrayBuffer();
          let text = carry + decoder.decode(bytes, { stream: end < file.size });
          if (text.includes("\0")) throw new Error("Binary file.");
          carry = "";
          if (end < file.size && text.endsWith("\r")) {
            carry = "\r";
            text = text.slice(0, -1);
          }
          feed(text.replace(/\r\n?/g, "\n"), source);
        }
        // Validate the entire UTF-8 file before exposing provisional hits.
        publish(hits);
      }
      total += count;
    } finally {
      matcher.free();
    }
  }
  async function* files(
    dir: FileSystemDirectoryHandle,
    path: string,
  ): AsyncGenerator<FileEntry> {
    for await (const entry of children(dir, path)) {
      if (entry.kind === "file") yield entry;
      else if (entry.name !== ".git" && entry.name !== "node_modules") {
        try {
          yield* files(entry.handle, entry.path);
        } catch {
          skipped++;
        }
      }
    }
  }
  if (job.file) await scan(job.file, true);
  else {
    // Include open drafts even if their backing file was removed on disk.
    const openEntries = job.openEntries ?? [];
    const openPaths = new Set(openEntries.map((entry) => entry.path));
    for (const entry of openEntries) {
      try {
        await scan(entry, true);
      } catch {
        skipped++;
      }
    }
    if (!job.root) throw new Error("Open a folder to search the workspace.");
    for await (const entry of files(job.root, "")) {
      if (openPaths.has(entry.path)) continue;
      try {
        await scan(entry, false);
      } catch {
        skipped++;
      }
    }
  }
  send({
    kind: "done",
    queryId: job.queryId,
    total,
    skipped,
    wasmBytes: wasm.memory.buffer.byteLength,
  });
}
