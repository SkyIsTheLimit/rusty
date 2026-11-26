export const MAX_FILE_BYTES = 64 * 1024 * 1024;
export const MAX_QUERY_BYTES = 4_096;
export const PREVIEW_LIMIT = 200;

export type Request =
  | { kind: "load"; id: number; file: File }
  | { kind: "search"; id: number; fileId: number; query: string };

export type LoadMetrics = {
  readMs: number;
  validateMs: number;
  initMs: number;
  copyMs: number;
};

export type SearchMetrics = {
  jsMs: number;
  wasmMs: number;
  samples: number;
  count: number;
  offsets: number[];
};

export type Reply =
  | ({ kind: "loaded"; id: number } & LoadMetrics)
  | ({ kind: "found"; id: number; fileId: number } & SearchMetrics)
  | {
      kind: "error";
      id: number;
      operation: "load" | "search";
      message: string;
    };
