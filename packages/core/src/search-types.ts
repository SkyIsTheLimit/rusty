import type { DiskStamp, FileEntry } from "./files";
export type SearchMode = "local" | "content" | "files";
export type SearchHit = {
  detail?: string;
  entry: FileEntry;
  from?: number;
  to?: number;
  line?: number;
  revision?: number;
  documentId?: number;
  stamp?: DiskStamp;
};
export const DISPLAY_LIMIT = 100;
export const RESULT_BYTES = 512 * 1024;
export type DraftChunk = {
  text: string;
  revision: number;
  documentId: number;
  done: boolean;
};
export type SearchSpec = {
  draftLength?: number;
  query: string;
  mode: SearchMode;
  root?: FileSystemDirectoryHandle;
  file?: FileEntry;
  openEntries?: FileEntry[];
  revision?: number;
  documentId?: number;
};
export type SearchCommand = SearchSpec & {
  kind: "start";
  queryId: number;
  chunk: number;
};
export type SearchMessage =
  | { kind: "draft"; queryId: number; path: string; offset: number }
  | { kind: "batch"; queryId: number; hits: SearchHit[] }
  | {
      kind: "done";
      queryId: number;
      total: number;
      skipped: number;
      wasmBytes: number;
    }
  | { kind: "error"; queryId: number; message: string };
export type SearchState = {
  phase: "idle" | "queued" | "running" | "done" | "error";
  queryId: number;
  hits: SearchHit[];
  total: number;
  skipped: number;
  needed: number;
  error?: string;
};
