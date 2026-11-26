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
    // Stub the native picker and permissions; persist genuine OPFS handles.
    FileSystemHandle.prototype.queryPermission = async function () {
      if (sessionStorage.getItem("holdFolderQuery") === "yes")
        await new Promise((resolve) => (window.finishFolderQuery = resolve));
      return sessionStorage.getItem("queryFolder") ?? "granted";
    };
    FileSystemHandle.prototype.requestPermission = async function () {
      window.restoreRequests = (window.restoreRequests ?? 0) + 1;
      if (!navigator.userActivation.isActive) throw new Error("No click");
      return sessionStorage.getItem("grantFolder") ?? "denied";
    };
    window.showOpenFilePicker = async () => {
      const root = await navigator.storage.getDirectory();
      return [await root.getFileHandle("Notes.txt", { create: true })];
    };
    window.showDirectoryPicker = async () => {
      window.pickerCalls = (window.pickerCalls ?? 0) + 1;
      const root = await navigator.storage.getDirectory();
      const name = sessionStorage.getItem("pickFolder") ?? "Saved Folder";
      const dir = await root.getDirectoryHandle(name, { create: true });
      await dir.getFileHandle(name + ".txt", { create: true });
      return dir;
    };
  });
  await page.goto("http://127.0.0.1:" + server.address().port);
  const explorer = page.getByRole("complementary", { name: "Workspace files" });
  const folder = (name) => explorer.getByRole("heading", { name, exact: true });
  const reopen = page.getByRole("button", { name: "Reopen Saved Folder" });
  async function remembered(name, open = true) {
    await page.waitForFunction(
      async ({ name, open }) => {
        const database = await new Promise((resolve, reject) => {
          const request = indexedDB.open("rusty", 1);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        try {
          return await new Promise((resolve, reject) => {
            const request = database
              .transaction("workspace")
              .objectStore("workspace")
              .get("recent");
            request.onsuccess = () => {
              const recent = request.result;
              resolve(
                recent?.entries[0]?.handle.name === name &&
                  Boolean(recent.activeFolder) === open,
              );
            };
            request.onerror = () => reject(request.error);
          });
        } finally {
          database.close();
        }
      },
      { name, open },
    );
  }

  await chooseMenu(page, "File", "Open Folder");
  await folder("Saved Folder").waitFor();
  await remembered("Saved Folder");
  await page.reload();
  await folder("Saved Folder").waitFor();
  await explorer.getByRole("button", { name: "Saved Folder.txt" }).waitFor();
  assert.equal(await page.evaluate(() => window.pickerCalls), undefined);

  await page.evaluate(() => sessionStorage.setItem("queryFolder", "prompt"));
  await page.reload();
  await reopen.waitFor();
  assert.equal(await page.evaluate(() => window.restoreRequests), undefined);
  await reopen.click();
  await page
    .locator("[data-sonner-toaster]")
    .getByText(/access was not granted/i)
    .waitFor();
  await page.evaluate(() => sessionStorage.setItem("grantFolder", "granted"));
  await reopen.click();
  await folder("Saved Folder").waitFor();
  assert.equal(await page.evaluate(() => window.restoreRequests), 2);
  assert.equal(await page.evaluate(() => window.pickerCalls), undefined);

  // A previously stored folder finishing after a fresh selection cannot win.
  await page.evaluate(() => {
    sessionStorage.setItem("queryFolder", "granted");
    sessionStorage.setItem("holdFolderQuery", "yes");
    sessionStorage.setItem("pickFolder", "Different Folder");
  });
  await page.reload();
  await page.waitForFunction(
    () => typeof window.finishFolderQuery === "function",
  );
  await chooseMenu(page, "File", "Open Folder");
  await folder("Different Folder").waitFor();
  await remembered("Different Folder");
  await page.evaluate(() => {
    sessionStorage.removeItem("holdFolderQuery");
    window.finishFolderQuery();
  });
  await page.reload();
  await folder("Different Folder").waitFor();
  assert.equal(await folder("Saved Folder").count(), 0);
  await explorer
    .getByRole("button", { name: "Different Folder.txt", exact: true })
    .click();
  const editor = page.getByRole("textbox", { name: "File contents" });
  await editor.fill("unsaved");
  page.once("dialog", (prompt) => prompt.dismiss());
  await chooseMenu(page, "File", "Close Folder");
  await folder("Different Folder").waitFor();
  assert.equal(await editor.innerText(), "unsaved");

  page.once("dialog", (prompt) => prompt.accept());
  await chooseMenu(page, "File", "Close Folder");
  const history = page.getByRole("region", {
    name: "Recent files and folders",
  });
  await history
    .getByRole("button", { name: "Reopen Different Folder" })
    .waitFor();
  await remembered("Different Folder", false);
  await page.reload();
  await history
    .getByRole("button", { name: "Reopen Different Folder" })
    .waitFor();
  assert.equal(await folder("Different Folder").count(), 0);

  await chooseMenu(page, "File", "Open File");
  await editor.waitFor();
  await remembered("Notes.txt", false);
  await page
    .getByRole("button", { name: "Close Notes.txt", exact: true })
    .click();
  await history.getByRole("button", { name: "Reopen Notes.txt" }).waitFor();
  assert.equal(
    await history.getByRole("button").first().getAttribute("aria-label"),
    "Reopen Notes.txt",
  );
  await history.getByRole("button", { name: "Reopen Notes.txt" }).click();
  await editor.waitFor();
  await page
    .getByRole("button", { name: "Close Notes.txt", exact: true })
    .click();
  assert.equal(
    await history.getByRole("button", { name: "Reopen Notes.txt" }).count(),
    1,
  );
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    await root.removeEntry("Notes.txt");
  });
  await history.getByRole("button", { name: "Reopen Notes.txt" }).click();
  await history
    .getByRole("button", { name: "Reopen Notes.txt" })
    .waitFor({ state: "hidden" });

  console.log(
    "Folder restore and recents passed: grant checks, newer folder selection, dirty-close protection, reload after explicit close, history dedupe, and stale file recovery.",
  );
} finally {
  await browser?.close();
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}
