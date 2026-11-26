export * from "./files";
export * from "./workspace";
export * from "./protocol";
export * from "./scheduler";
export * from "./search-types";
export function createByteBenchmarkWorker() {
  return new Worker(new URL("./search.worker.ts", import.meta.url), {
    type: "module",
    name: "rusty-byte-benchmark",
  });
}
