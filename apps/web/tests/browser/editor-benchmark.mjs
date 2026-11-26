import { chooseMenu } from "./menu.mjs";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { chromium } from "playwright-core";
import { staticPreview } from "../../scripts/static-preview.mjs";
const exec = promisify(execFile);
const server = await staticPreview(0);
const base = "http://127.0.0.1:" + server.address().port;
// Probe a fresh production worker at the first draft request, after Wasm init.
// CDP's backing-store measurement can include Wasm, so report it separately.
async function calibrate(page, cdp) {
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const handle = await root.getFileHandle("a.txt");
    const worker = new Worker(window.bench.url, {
      type: "module",
      name: "reservation-probe",
    });
    window.bench.probe = worker;
    await new Promise((resolve, reject) => {
      worker.onerror = (e) => reject(new Error(e.message));
      worker.onmessage = ({ data }) => {
        if (data.kind === "draft") resolve();
      };
      worker.postMessage({
        kind: "start",
        queryId: 1,
        mode: "local",
        root,
        file: { kind: "file", name: "a.txt", path: "a.txt", handle },
        revision: 0,
        documentId: 1,
        query: "needle",
        chunk: 262144,
      });
    });
  });
  const targets = await cdp.send("Target.getTargets");
  const target = targets.targetInfos.find(
    (t) => t.type === "worker" && t.url.includes("scan.worker-"),
  );
  assert(target, "Missing calibration worker");
  const { sessionId } = await cdp.send("Target.attachToTarget", {
    targetId: target.targetId,
  });
  async function heap(id) {
    const reply = new Promise((resolve, reject) => {
      const handler = (e) => {
        const result = JSON.parse(e.message);
        if (e.sessionId !== sessionId || result.id !== id) return;
        cdp.off("Target.receivedMessageFromTarget", handler);
        if (result.error) reject(new Error(result.error.message));
        else resolve(result.result);
      };
      cdp.on("Target.receivedMessageFromTarget", handler);
    });
    await cdp.send("Target.sendMessageToTarget", {
      sessionId,
      message: JSON.stringify({ id, method: "Runtime.getHeapUsage" }),
    });
    return reply;
  }
  try {
    const baseline = await heap(1);
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          const w = window.bench.probe;
          w.onmessage = ({ data }) => {
            if (data.kind === "draft") resolve();
          };
          w.postMessage({
            kind: "chunk",
            value: {
              documentId: 1,
              revision: 0,
              text: "界".repeat(65536),
              done: false,
            },
          });
        }),
    );
    return { baseline, afterDraftChunk: await heap(2) };
  } finally {
    await cdp.send("Target.detachFromTarget", { sessionId });
    await page.evaluate(() => window.bench.probe.terminate());
  }
}
async function scenario(loaded) {
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ??
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  });
  const page = await browser.newPage();
  const cdp = await browser.newBrowserCDPSession();
  let sample,
    peak = 0,
    collecting = false;
  try {
    await page.addInitScript(() => {
      window.showDirectoryPicker = () => navigator.storage.getDirectory();
      const live = new Set();
      window.bench = { live, firstHits: [], wasmBytes: [], peakWorkers: 0 };
      window.Worker = class extends Worker {
        constructor(url, opts) {
          super(url, opts);
          if (opts.name === "rusty-search") {
            window.bench.url = String(url);
            live.add(this);
            window.bench.peakWorkers = Math.max(
              window.bench.peakWorkers,
              live.size,
            );
            this.addEventListener("message", ({ data }) => {
              if (data.kind === "batch" && !this.seen) {
                this.seen = true;
                window.bench.firstHits.push(performance.now() - this.queryAt);
              }
              if (data.kind === "done")
                window.bench.wasmBytes.push(data.wasmBytes);
            });
          }
        }
        postMessage(data, ...args) {
          if (data.kind === "start") this.queryAt = window.bench.queryAt;
          super.postMessage(data, ...args);
          if (data.kind === "start" && live.size === 3 && window.bench.begin) {
            const begin = window.bench.begin;
            delete window.bench.begin;
            queueMicrotask(begin);
          }
        }
        terminate() {
          live.delete(this);
          super.terminate();
        }
      };
      window.bench.changeQueries = (q) => {
        window.bench.queryAt = performance.now();
        for (const input of document.querySelectorAll('input[type="search"]')) {
          Object.getOwnPropertyDescriptor(
            HTMLInputElement.prototype,
            "value",
          ).set.call(input, q);
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }
      };
    });
    await page.goto(base);
    await page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const line = "needle ".padEnd(127, "x") + "\n";
      const fixture = line.repeat(49152); // 6 MiB
      for (const name of ["a.txt", "b.txt", "edit.txt", "unopened.txt"]) {
        const f = await root.getFileHandle(name, { create: true });
        const w = await f.createWritable();
        await w.write(fixture);
        await w.close();
      }
    });
    await chooseMenu(page, "File", "Open Folder");
    const tree = page.getByRole("complementary", { name: "Workspace files" });
    for (const name of ["a.txt", "b.txt"]) {
      await tree.getByRole("button", { name, exact: true }).click();
      await chooseMenu(page, "Edit", "Search File");
      await page.getByRole("searchbox", { name: "Find in " + name }).waitFor();
    }
    await chooseMenu(page, "Edit", "Search Workspace");
    await page.getByRole("searchbox", { name: "Workspace Search" }).waitFor();
    const pids = (await cdp.send("SystemInfo.getProcessInfo")).processInfo
      .filter((p) => p.type === "renderer")
      .map((p) => p.id);
    assert(pids.length > 0);
    async function rss() {
      if (collecting) return;
      collecting = true;
      try {
        const { stdout } = await exec("ps", [
          "-o",
          "rss=",
          "-p",
          pids.join(","),
        ]);
        peak = Math.max(
          peak,
          stdout
            .trim()
            .split(/\s+/)
            .reduce((v, n) => v + Number(n), 0) * 1024,
        );
      } finally {
        collecting = false;
      }
    }
    await rss();
    sample = setInterval(() => void rss(), 50);
    const timings = {};
    for (const [i, op] of ["open", "type", "save"].entries()) {
      await page.waitForFunction(() => window.bench.live.size === 0);
      timings[op] = await page.evaluate(
        ({ op, i, loaded }) =>
          new Promise((resolve, reject) => {
            const bench = window.bench;
            const timeout = setTimeout(
              () => reject(new Error("Benchmark timed out during " + op)),
              15000,
            );
            function begin() {
              const workers = bench.live.size,
                start = performance.now();
              const editor = document.querySelector(
                '[aria-label="File contents"]',
              );
              if (op === "open")
                document.querySelector('button[title="edit.txt"]').click();
              if (op === "type") {
                editor.focus();
                document.execCommand("insertText", false, "bench-edit ");
              }
              if (op === "save") {
                const mac = navigator.platform.includes("Mac");
                editor.focus();
                editor.dispatchEvent(
                  new KeyboardEvent("keydown", {
                    key: "s",
                    metaKey: mac,
                    ctrlKey: !mac,
                    bubbles: true,
                    cancelable: true,
                  }),
                );
              }
              function painted() {
                const text = document.querySelector(
                  '[aria-label="File contents"]',
                )?.textContent;
                const active = document.querySelector(
                  'nav button[aria-current="page"]',
                )?.title;
                const dirty = document
                  .querySelector("footer")
                  .textContent.includes("Unsaved changes");
                const ready =
                  op === "open"
                    ? active === "edit.txt" && text?.includes("needle")
                    : op === "type"
                      ? dirty && text?.includes("bench-edit")
                      : !dirty;
                if (!ready) {
                  requestAnimationFrame(painted);
                  return;
                }
                requestAnimationFrame(() => {
                  clearTimeout(timeout);
                  resolve({
                    ms: +(performance.now() - start).toFixed(1),
                    searchWorkersAtStart: workers,
                  });
                });
              }
              requestAnimationFrame(painted);
            }
            if (loaded) {
              bench.begin = begin;
              bench.changeQueries(["needle", "need", "nee"][i]);
            } else begin();
          }),
        { op, i, loaded },
      );
      assert.equal(timings[op].searchWorkersAtStart, loaded ? 3 : 0);
    }
    await page.waitForFunction(() => window.bench.live.size === 0);
    await rss();
    const stats = await page.evaluate(() => ({
      firstResultMs: window.bench.firstHits.length
        ? +Math.min(...window.bench.firstHits).toFixed(1)
        : null,
      peakSearchWorkers: window.bench.peakWorkers,
      maxWasmBytes: Math.max(0, ...window.bench.wasmBytes),
    }));
    const saved = await page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const f = await (await root.getFileHandle("edit.txt")).getFile();
      return (await f.slice(0, 100).text()).includes("bench-edit");
    });
    assert(saved);
    clearInterval(sample);
    const reservationProbe = loaded ? await calibrate(page, cdp) : undefined;
    return {
      browser: browser.version(),
      timings,
      ...stats,
      peakSampledRendererRssMB: +(peak / 1e6).toFixed(1),
      reservationProbe,
    };
  } finally {
    clearInterval(sample);
    await browser.close();
  }
}
try {
  for (const loaded of [false, true])
    console.log(
      JSON.stringify(
        { concurrentSearches: loaded, ...(await scenario(loaded)) },
        null,
        2,
      ),
    );
} finally {
  await new Promise((r) => server.close(r));
}
