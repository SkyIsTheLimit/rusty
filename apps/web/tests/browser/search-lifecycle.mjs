import { chooseMenu } from "./menu.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { staticPreview } from "../../scripts/static-preview.mjs";
const server = await staticPreview(0);
let browser;
let page;
try {
  browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ??
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  });
  page = await browser.newPage();
  page.setDefaultTimeout(9000);
  await page.addInitScript(() => {
    window.showDirectoryPicker = () => navigator.storage.getDirectory();
    localStorage.setItem("rusty.searchMemoryMB", "5");
    const live = new Set(),
      starts = [];
    window.workers = {
      live,
      starts,
      release: (mode) => [...live].find((w) => w.job?.mode === mode)?.run(),
    };
    window.Worker = class extends Worker {
      constructor(url, opts) {
        super(url, opts);
        this.workerName = opts.name;
        live.add(this);
      }
      postMessage(data, ...args) {
        if (data.kind === "start") {
          starts.push({
            mode: data.mode,
            path: data.file?.path,
            query: data.query,
          });
          this.job = data;
          this.run = () => super.postMessage(data, ...args);
        } else super.postMessage(data, ...args);
      }
      terminate() {
        live.delete(this);
        super.terminate();
      }
    };
  });
  await page.goto("http://127.0.0.1:" + server.address().port);
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    for (const name of ["A.txt", "B.txt", "large.txt"]) {
      const stream = await (
        await root.getFileHandle(name, { create: true })
      ).createWritable();
      // UTF-8 scalar and CRLF split by the default disk chunk boundary.
      await stream.write(
        name === "large.txt"
          ? ".".repeat(262143) + "🙂needle\r\nmore"
          : "é🙂needle",
      );
      await stream.close();
    }
  });
  await chooseMenu(page, "File", "Open Folder");
  const tree = page.getByRole("complementary", { name: "Workspace files" });
  const sidebar = page.getByRole("complementary", { name: "Workspace Search" });
  const wait = "Waiting for some memory to free up";
  const setBudget = async (panel, mb) => {
    await panel
      .getByRole("spinbutton", { name: /Search memory budget/ })
      .fill(String(mb));
    await panel.getByRole("button", { name: "Apply", exact: true }).click();
  };
  async function setSettingsBudget(mb) {
    await chooseMenu(page, "File", "Settings");
    const settings = page.getByRole("dialog", { name: "Settings" });
    await settings
      .getByRole("spinbutton", { name: "Max memory consumption (MB)" })
      .fill(String(mb));
    await settings.getByRole("button", { name: "Save", exact: true }).click();
    await settings.waitFor({ state: "hidden" });
  }
  const count = async (n) =>
    page.waitForFunction((want) => window.workers.live.size === want, n);
  const release = (mode) =>
    page.evaluate((m) => window.workers.release(m), mode);
  const find = (path) =>
    page.getByRole("region", { name: "Find in " + path, exact: true });
  async function startFind(path) {
    await tree.getByRole("button", { name: path, exact: true }).click();
    await chooseMenu(page, "Edit", "Search File");
    await find(path).getByRole("searchbox").fill("needle");
  }
  await startFind("A.txt");
  await count(2);
  await chooseMenu(page, "Edit", "Search Workspace");
  await sidebar.getByRole("searchbox").fill("needle");
  await sidebar.getByText(wait, { exact: true }).waitFor();
  await startFind("B.txt");
  const b = find("B.txt");
  await b.getByText(wait, { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.workers.starts.length), 1);
  await b.getByRole("button", { name: "Cancel search" }).click();
  await b.getByText("Search cancelled").waitFor();
  await b.getByRole("button", { name: "Search again" }).click();
  await b.getByText(wait).waitFor();
  await release("local");
  await page.waitForFunction(
    () => window.workers.starts.at(-1)?.path === "B.txt",
  );
  await release("local");
  await b.getByText("1 match", { exact: true }).waitFor();
  await page.waitForFunction(
    () => window.workers.starts.at(-1)?.mode === "content",
  );
  // A completed local panel retains its result after termination.
  await b.getByRole("searchbox").fill("é");
  await b.getByText(wait).waitFor();
  await b.getByRole("button", { name: "Adjust max memory" }).click();
  await setBudget(b, 12);
  await page.waitForFunction(() => window.workers.starts.at(-1)?.query === "é");
  await count(3);
  // Superseding a running query terminates its worker before starting another.
  await b.getByRole("searchbox").fill("🙂");
  await page.waitForFunction(
    () => window.workers.starts.at(-1)?.query === "🙂",
  );
  await count(3);
  await release("local");
  await release("content");
  await sidebar.getByText("3 matches", { exact: true }).waitFor();
  await count(1);
  await b.getByRole("button", { name: "Next", exact: true }).click();
  assert.equal(
    await page.evaluate(() => window.getSelection().toString()),
    "🙂",
  );
  await sidebar.getByRole("button", { name: /large\.txt:1/ }).click();
  await page.getByText(/Ln 1, Col 262146/).waitFor();
  await page.getByRole("button", { name: "Close workspace search" }).click();
  await count(1);
  await setSettingsBudget(1);
  await startFind("large.txt");
  await page
    .locator("[data-sonner-toaster]")
    .getByText(/needs at least/)
    .waitFor();
  await count(1);
  // An impossible request is actionable without leaving it in the queue.
  await setBudget(find("large.txt"), 4);
  await find("large.txt").getByRole("button", { name: "Search again" }).click();
  await count(2);
  await page.waitForFunction(() =>
    [...window.workers.live].some((w) => w.job?.file?.path === "large.txt"),
  );
  await page.evaluate(() => {
    const worker = [...window.workers.live].find(
      (w) => w.job?.file?.path === "large.txt",
    );
    worker.job.revision++;
    worker.run();
  });
  await page
    .locator("[data-sonner-toaster]")
    .getByText(/draft changed/)
    .waitFor();
  await count(1);
  // Verify an actual cross-chunk match in a file above the edit limit, and
  // a deleted file whose unsaved revision is still visible in an editor tab.
  await find("large.txt").getByRole("button", { name: "Close Find" }).click();
  await setSettingsBudget(100);
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const h = await root.getFileHandle("over-limit.txt", { create: true });
    const w = await h.createWritable();
    await w.write(
      ".".repeat(262142) +
        "🌲cross" +
        ".".repeat(262144 - 8 - 2) +
        "\r\nend" +
        ".".repeat(8 * 1024 * 1024),
    );
    await w.close();
  });
  await tree.getByRole("button", { name: "B.txt", exact: true }).click();
  const editor = page.getByRole("textbox", { name: "File contents" });
  await editor.fill("visible-only-draft");
  await page.evaluate(async () => {
    await (await navigator.storage.getDirectory()).removeEntry("B.txt");
  });
  await chooseMenu(page, "Edit", "Search Workspace");
  for (const [query, path] of [
    ["🌲cross", "over-limit.txt"],
    ["visible-only-draft", "B.txt"],
  ]) {
    await sidebar.getByRole("searchbox").fill(query);
    await page.waitForFunction(
      (q) =>
        [...window.workers.live].some(
          (w) => w.job?.mode === "content" && w.job.query === q,
        ),
      query,
    );
    await release("content");
    await sidebar.getByText("1 match", { exact: true }).waitFor();
    await sidebar
      .getByRole("button", { name: path + ":1", exact: true })
      .waitFor();
    if (path === "over-limit.txt") {
      await sidebar
        .getByRole("button", { name: path + ":1", exact: true })
        .click();
      await page
        .locator("[data-sonner-toaster]")
        .getByText(/up to 8 MiB/)
        .waitFor();
    }
  }
  console.log(
    "Search lifecycle passed: queued before spawn, visible-file priority, inline budget changes, cancellation, supersession, failure cleanup, UTF-16 highlighting and zero idle search workers.",
  );
} catch (error) {
  if (page)
    console.error(
      await page
        .evaluate(() => ({
          starts: window.workers.starts,
          live: [...window.workers.live].map(
            (w) => w.job?.query ?? w.workerName,
          ),
          panels: [
            ...document.querySelectorAll("section[aria-label^=Find]"),
          ].map((p) => [p.hidden, p.innerText.slice(0, 240)]),
        }))
        .catch(() => undefined),
    );
  throw error;
} finally {
  try {
    await browser?.close();
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}
