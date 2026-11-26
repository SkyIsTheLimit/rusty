import { PREVIEW_LIMIT } from "./protocol";

export function searchBytes(
  bytes: Uint8Array,
  needle: Uint8Array,
): Uint32Array {
  const result = new Uint32Array(PREVIEW_LIMIT + 1);
  if (needle.length === 0 || needle.length > bytes.length)
    return result.slice(0, 1);

  // Identical KMP failure-table/scan algorithm to the Rust comparison.
  const prefix = new Uint32Array(needle.length);
  let matched = 0;
  for (let i = 1; i < needle.length; i++) {
    while (matched > 0 && needle[i] !== needle[matched])
      matched = prefix[matched - 1];
    if (needle[i] === needle[matched]) matched++;
    prefix[i] = matched;
  }

  matched = 0;
  let length = 1;
  for (let i = 0; i < bytes.length; i++) {
    while (matched > 0 && bytes[i] !== needle[matched])
      matched = prefix[matched - 1];
    if (bytes[i] === needle[matched]) matched++;
    if (matched === needle.length) {
      result[0]++;
      if (length <= PREVIEW_LIMIT) result[length++] = i + 1 - matched;
      matched = prefix[matched - 1];
    }
  }
  return result.slice(0, length);
}

export function benchmark(
  ts: () => Uint32Array,
  wasm: () => Uint32Array,
  samples: number,
) {
  const expected = ts();
  const actual = wasm(); // Warm both engines, outside the timed trials.
  if (
    expected.length !== actual.length ||
    expected.some((n, i) => n !== actual[i])
  ) {
    throw new Error("The two search engines disagree.");
  }

  const jsTimes: number[] = [];
  const wasmTimes: number[] = [];
  const measure = (run: () => Uint32Array, times: number[]) => () => {
    const start = performance.now();
    const result = run();
    times.push(performance.now() - start);
    if (result[0] !== expected[0])
      throw new Error("Search count changed during benchmark.");
  };
  const runJs = measure(ts, jsTimes);
  const runWasm = measure(wasm, wasmTimes);
  for (let i = 0; i < samples; i++) {
    if (i % 2 === 0) {
      runJs();
      runWasm();
    } else {
      runWasm();
      runJs();
    }
  }

  const median = (times: number[]) =>
    times.sort((a, b) => a - b)[Math.floor(times.length / 2)];
  return {
    jsMs: median(jsTimes),
    wasmMs: median(wasmTimes),
    samples,
    count: actual[0],
    offsets: Array.from(actual.subarray(1)),
  };
}
