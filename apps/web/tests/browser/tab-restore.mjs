import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { staticPreview } from "../../scripts/static-preview.mjs";
import { chooseMenu } from "./menu.mjs";

const server = await staticPreview(0);
let browser;
try {
  browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ??
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  });
  const page = await browser.newPage();
  await page.addInitScript(() => {
    FileSystemHandle.prototype.queryPermission = async function () {
      return sessionStorage.getItem("permission:" + this.name) ?? "granted";
    };
    FileSystemHandle.prototype.requestPermission = async () => {
      if (!navigator.userActivation.isActive)
        throw new Error("Unexpected permission prompt");
      return "granted";
    };
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle("Workspace");
    window.showOpenFilePicker = async () => [
      await (
        await navigator.storage.getDirectory()
      ).getFileHandle("External.txt"),
    ];
  });
  await page.goto("http://127.0.0.1:" + server.address().port);
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const directory = await root.getDirectoryHandle("Workspace", {
      create: true,
    });
    const nested = await directory.getDirectoryHandle("Sub", { create: true });
    for (const [parent, name] of [
      [directory, "Alpha.txt"],
      [nested, "Beta.txt"],
      [root, "External.txt"],
    ]) {
      const handle = await parent.getFileHandle(name, { create: true });
      const writable = await handle.createWritable();
      await writable.write("Original " + name);
      await writable.close();
    }
  });
  const tree = page.getByRole("complementary", { name: "Workspace files" });
  const tabs = page.getByRole("navigation", { name: "Open files" });
  const editor = page.getByRole("textbox", { name: "File contents" });
  const select = (name) =>
    tree.getByRole("button", { name, exact: true }).click();
  const labels = () =>
    tabs
      .getByRole("button")
      .allTextContents()
      .then((names) => names.filter((name) => name !== "×"));
  async function waitForSession(selected, paths) {
    await page.waitForFunction(
      async ({ selected, paths }) => {
        const db = await new Promise((resolve, reject) => {
          const request = indexedDB.open("rusty", 1);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        try {
          const history = await new Promise((resolve, reject) => {
            const request = db
              .transaction("workspace")
              .objectStore("workspace")
              .get("recent");
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
          const tabs = history?.tabs;
          return (
            tabs?.selected === selected &&
            JSON.stringify(tabs.entries.map(({ path }) => path)) ===
              JSON.stringify(paths)
          );
        } finally {
          db.close();
        }
      },
      { selected, paths },
    );
  }

  await chooseMenu(page, "File", "Open Folder");
  await select("Alpha.txt");
  await editor.getByText("Original Alpha.txt").waitFor();
  await chooseMenu(page, "File", "Open File");
  await editor.getByText("Original External.txt").waitFor();
  await select("Sub");
  await select("Beta.txt");
  await editor.getByText("Original Beta.txt").waitFor();
  await tabs.getByRole("button", { name: "Alpha.txt", exact: true }).click();
  await waitForSession("Alpha.txt", [
    "Alpha.txt",
    "/External.txt",
    "Sub/Beta.txt",
  ]);
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const folder = await root.getDirectoryHandle("Workspace");
    const stream = await (
      await folder.getFileHandle("Alpha.txt")
    ).createWritable();
    await stream.write("Updated on disk");
    await stream.close();
  });
  await page.reload();
  await editor.getByText("Updated on disk").waitFor();
  assert.deepEqual(await labels(), ["Alpha.txt", "External.txt", "Beta.txt"]);
  assert.equal(
    await tabs
      .getByRole("button", { name: "Alpha.txt", exact: true })
      .getAttribute("aria-current"),
    "page",
  );
  await page.evaluate(() =>
    sessionStorage.setItem("permission:Workspace", "prompt"),
  );
  await page.reload();
  await editor.getByText("Original External.txt").waitFor();
  assert.deepEqual(await labels(), ["External.txt"]);
  await page.evaluate(() => sessionStorage.removeItem("permission:Workspace"));
  await chooseMenu(page, "File", "Open Folder");
  await editor.getByText("Updated on disk").waitFor();
  assert.deepEqual(await labels(), ["Alpha.txt", "External.txt", "Beta.txt"]);
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const folder = await root.getDirectoryHandle("Workspace");
    await folder.removeEntry("Alpha.txt");
    sessionStorage.setItem("permission:External.txt", "denied");
  });
  await page.reload();
  await editor.getByText("Original Beta.txt").waitFor();
  assert.deepEqual(await labels(), ["Beta.txt"]);
  await chooseMenu(page, "File", "Close Folder");
  await waitForSession("", []);
  await page.reload();
  await page.getByRole("heading", { name: "Open a file or folder" }).waitFor();
  assert.deepEqual(await labels(), []);

  await chooseMenu(page, "File", "Open File");
  await editor.getByText("Original External.txt").waitFor();
  await waitForSession("/External.txt", ["/External.txt"]);
  await page.evaluate(() =>
    sessionStorage.removeItem("permission:External.txt"),
  );
  await page.reload();
  await editor.getByText("Original External.txt").waitFor();
  assert.deepEqual(await labels(), ["External.txt"]);
  console.log(
    "Tab restore passed: order, selection, current disk contents, folder closure, stale or denied tabs, and standalone restore.",
  );
} finally {
  await browser?.close();
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}
