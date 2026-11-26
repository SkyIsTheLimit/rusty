import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { chooseMenu } from "./menu.mjs";
import { staticPreview } from "../../scripts/static-preview.mjs";

const server = await staticPreview(0);
const base = `http://127.0.0.1:${server.address().port}`;
const dir = await mkdtemp(join(tmpdir(), "rusty-drop-"));
let browser;
try {
  const folder = join(dir, "new-workspace");
  const replacement = join(dir, "replacement");
  const first = join(dir, "first.txt");
  const extra = join(dir, "extra.txt");
  await Promise.all([mkdir(folder), mkdir(replacement)]);
  await Promise.all([
    writeFile(first, "First file contents"),
    writeFile(extra, "Extra file contents"),
    writeFile(join(folder, "nested.txt"), "New workspace file"),
    writeFile(
      join(replacement, "replacement.txt"),
      "Replacement workspace file",
    ),
  ]);

  browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ??
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  const cdp = await page.context().newCDPSession(page);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(base);
  await page.getByRole("button", { name: "Open File", exact: true }).waitFor();
  const surface = page.getByRole("region", { name: "Editor", exact: true });
  const tabs = page.getByRole("navigation", { name: "Open files" });
  const workspace = page.getByRole("complementary", {
    name: "Workspace files",
  });
  const editor = page.getByRole("textbox", { name: "File contents" });

  // Send Chromium the same native path payload it receives from desktop drags.
  async function drop(path, target = surface, checkOverlay = false) {
    const box = await target.boundingBox();
    assert(box);
    const event = {
      x: box.x + box.width / 2,
      y: box.y + Math.min(20, box.height / 2),
      data: { items: [], files: [path], dragOperationsMask: 1 },
    };
    for (const type of ["dragEnter", "dragOver"])
      await cdp.send("Input.dispatchDragEvent", { ...event, type });
    if (checkOverlay) {
      await surface.getByText("Drop a file or folder to open").waitFor();
    }
    await cdp.send("Input.dispatchDragEvent", { ...event, type: "drop" });
  }

  await drop(first, surface, true);
  await editor.getByText("First file contents", { exact: true }).waitFor();
  await surface
    .getByText("Drop a file or folder to open")
    .waitFor({ state: "hidden" });
  await drop(extra, editor);
  await editor.getByText("Extra file contents", { exact: true }).waitFor();
  await tabs.getByRole("button", { name: "first.txt", exact: true }).waitFor();
  await editor.fill("Unsaved draft");
  await page.getByText("Unsaved changes", { exact: true }).waitFor();

  async function respond(action) {
    const dialog = await page.waitForEvent("dialog", { timeout: 8000 });
    try {
      assert.match(dialog.message(), /Discard unsaved changes/);
    } finally {
      await dialog[action]();
    }
  }

  await Promise.all([respond("dismiss"), drop(folder, editor)]);
  await editor.getByText("Unsaved draft", { exact: true }).waitFor();
  assert.equal(await workspace.count(), 0);

  await Promise.all([respond("accept"), drop(folder, editor)]);
  await workspace
    .getByRole("button", { name: "nested.txt", exact: true })
    .waitFor();
  assert.equal(await tabs.getByRole("button").count(), 0);
  await workspace
    .getByRole("button", { name: "nested.txt", exact: true })
    .click();
  await editor.getByText("New workspace file", { exact: true }).waitFor();
  await drop(extra, editor);
  await editor.getByText("Extra file contents", { exact: true }).waitFor();
  await tabs.getByRole("button", { name: "nested.txt", exact: true }).waitFor();
  assert.equal(await workspace.count(), 1);
  await drop(replacement, editor);
  await workspace
    .getByRole("button", { name: "replacement.txt", exact: true })
    .waitFor();
  assert.equal(
    await workspace
      .getByRole("button", { name: "nested.txt", exact: true })
      .count(),
    0,
  );
  assert.equal(await tabs.getByRole("button").count(), 0);
  await chooseMenu(page, "File", "Close Folder");
  const recent = page.getByRole("region", { name: "Recent files and folders" });
  await recent
    .getByRole("button", { name: "Reopen nested.txt", exact: true })
    .click();
  await editor.getByText("New workspace file", { exact: true }).waitFor();
  await tabs
    .getByRole("button", { name: "Close nested.txt", exact: true })
    .click();
  await recent
    .getByRole("button", { name: "Reopen extra.txt", exact: true })
    .click();
  await editor.getByText("Extra file contents", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Desktop file/folder drop: tabs, workspace replacement, and unsaved edits passed.",
  );
} finally {
  await browser?.close();
  server.close();
  await rm(dir, { recursive: true, force: true });
}
