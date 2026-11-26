import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { staticPreview } from "../../scripts/static-preview.mjs";
import { chooseMenu, menuItem } from "./menu.mjs";

const server = await staticPreview(0);
let browser;
try {
  browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ??
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(8500);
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
      if (this.kind === "file" && sessionStorage.getItem("blockRecentFile"))
        return "denied";
      return sessionStorage.getItem("grantFolder") ?? "denied";
    };
    window.showOpenFilePicker = async ({ startIn }) => {
      if (!navigator.userActivation.isActive)
        throw new Error("No click for picker");
      window.filePickerStart = startIn?.name;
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

  async function openRecent({ keyboard = false } = {}) {
    const trigger = await menuItem(page, "File", "Open Recent");
    if (keyboard) {
      await trigger.focus();
      await trigger.press("ArrowRight");
    } else {
      await trigger.hover();
    }
    const submenu = page.getByRole("menu", {
      name: "Open Recent",
      exact: true,
    });
    await submenu.waitFor();
    return submenu;
  }

  const emptyRecent = await openRecent({ keyboard: true });
  assert.equal(
    await emptyRecent
      .getByRole("menuitem", { name: "No recent folders or files" })
      .isDisabled(),
    true,
  );
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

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
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const workspace = await root.getDirectoryHandle("Different Folder");
    const rules = await workspace.getFileHandle(".gitignore", { create: true });
    const write = await rules.createWritable();
    await write.write("Different Folder.txt\n");
    await write.close();
  });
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
    .getByRole("button", { name: "Reopen Different Folder", exact: true })
    .waitFor();
  await remembered("Different Folder.txt", false);
  await page.reload();
  await history
    .getByRole("button", { name: "Reopen Different Folder", exact: true })
    .waitFor();
  assert.equal(await folder("Different Folder").count(), 0);

  await chooseMenu(page, "File", "Open File");
  await editor.waitFor();
  await remembered("Notes.txt", false);
  await page
    .getByRole("button", { name: "Close Notes.txt", exact: true })
    .click();
  const recentFolders = history.getByRole("region", {
    name: "Recent Folders",
    exact: true,
  });
  const recentFiles = history.getByRole("region", {
    name: "Recent Files",
    exact: true,
  });
  await recentFiles.getByRole("button", { name: "Reopen Notes.txt" }).waitFor();
  await recentFiles
    .getByRole("button", { name: "Reopen Notes.txt", exact: true })
    .locator('span[class~="text-foreground/75"]')
    .waitFor();
  await recentFiles
    .getByRole("button", { name: "Reopen Different Folder.txt", exact: true })
    .locator('span[class~="text-foreground/25"]')
    .waitFor();
  const foldersBox = await recentFolders.boundingBox();
  const filesBox = await recentFiles.boundingBox();
  assert(
    filesBox.y >= foldersBox.y + foldersBox.height,
    "Files appear below folders",
  );
  assert.equal(
    await recentFiles
      .getByRole("listitem")
      .first()
      .getByRole("button")
      .getAttribute("aria-label"),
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
  await recentFolders
    .getByRole("button", { name: "Reopen Different Folder", exact: true })
    .click();
  await folder("Different Folder").waitFor();
  const scoped = page.getByRole("region", { name: "Recent workspace items" });
  await scoped
    .getByRole("button", { name: "Reopen Different Folder.txt", exact: true })
    .waitFor();
  const ignoredRecent = scoped.getByRole("button", {
    name: "Reopen Different Folder.txt",
    exact: true,
  });
  await ignoredRecent.locator('span[class~="text-foreground/25"]').waitFor();
  const explorerMenu = explorer.getByRole("button", {
    name: "Explorer actions",
  });
  const toggleIgnore = page.getByRole("menuitemcheckbox", {
    name: "Respect .gitignore",
  });
  await explorerMenu.click();
  await toggleIgnore.click();
  await ignoredRecent.locator('span[class~="text-foreground/75"]').waitFor();
  await explorerMenu.click();
  await toggleIgnore.click();
  await ignoredRecent.locator('span[class~="text-foreground/25"]').waitFor();
  assert.equal(
    await scoped
      .getByRole("heading", { name: "Recent Folders", exact: true })
      .count(),
    0,
  );
  assert.equal(
    await scoped
      .getByRole("button", { name: "Reopen Notes.txt", exact: true })
      .count(),
    0,
  );
  await page.getByRole("img", { name: "Rusty", exact: true }).waitFor();
  for (const name of ["Open Folder", "Open File"])
    assert.equal(
      await page.getByRole("button", { name, exact: true }).count(),
      0,
    );
  await scoped
    .getByRole("button", { name: "Reopen Different Folder.txt", exact: true })
    .click();
  await editor.waitFor();
  const closeScopedFile = page.getByRole("button", {
    name: "Close Different Folder.txt",
    exact: true,
  });
  await closeScopedFile.click();
  await scoped.getByRole("button", { name: "Clear recent files" }).click();
  await scoped.getByText("No recent files", { exact: true }).waitFor();
  await chooseMenu(page, "File", "Close Folder");
  await recentFiles
    .getByRole("button", { name: "Reopen Notes.txt", exact: true })
    .waitFor();
  assert.equal(
    await recentFiles
      .getByRole("button", { name: "Reopen Different Folder.txt", exact: true })
      .count(),
    0,
  );

  // Add the scoped entry back so the menu below exercises both sources.
  await recentFolders
    .getByRole("button", { name: "Reopen Different Folder", exact: true })
    .click();
  await explorer
    .getByRole("button", { name: "Different Folder.txt", exact: true })
    .click();
  await editor.waitFor();
  await closeScopedFile.click();
  await chooseMenu(page, "File", "Close Folder");

  // The browser can revoke access since the last visit. Selecting the file
  // again uses a fresh gesture and starts the picker at its prior location.
  await page.evaluate(() => sessionStorage.setItem("blockRecentFile", "yes"));
  await recentFiles.getByRole("button", { name: "Reopen Notes.txt" }).click();
  const recovery = page
    .locator("[data-sonner-toaster]")
    .getByRole("button", { name: "Select File", exact: true });
  await recovery.click();
  await editor.waitFor();
  assert.equal(await page.evaluate(() => window.filePickerStart), "Notes.txt");
  await page
    .getByRole("button", { name: "Close Notes.txt", exact: true })
    .click();
  await page.evaluate(async () => {
    sessionStorage.removeItem("blockRecentFile");
    const root = await navigator.storage.getDirectory();
    await root.removeEntry("Notes.txt");
  });
  await history.getByRole("button", { name: "Reopen Notes.txt" }).click();
  await history
    .getByRole("button", { name: "Reopen Notes.txt" })
    .waitFor({ state: "hidden" });

  // Workspace-open files are remembered too. The submenu groups them after
  // folders even when a file was the most recently opened item.
  const recent = await openRecent();
  const groups = recent.getByRole("group");
  assert.equal(await groups.count(), 2);
  assert.match(await groups.first().innerText(), /^Folders/);
  assert.match(await groups.last().innerText(), /^Files/);
  await groups
    .last()
    .getByRole("menuitem", { name: "Different Folder.txt", exact: true })
    .click();
  await editor.waitFor();
  assert.equal(await folder("Different Folder").count(), 0);

  const folders = (await openRecent()).getByRole("group").first();
  await folders
    .getByRole("menuitem", { name: "Different Folder", exact: true })
    .click();
  await folder("Different Folder").waitFor();
  assert.equal(await editor.count(), 0);
  assert.equal(await page.evaluate(() => window.pickerCalls), undefined);

  await chooseMenu(page, "File", "Close Folder");
  await recentFiles
    .getByRole("button", { name: "Clear recent files", exact: true })
    .click();
  await recentFiles.getByText("No recent files", { exact: true }).waitFor();
  await recentFolders
    .getByRole("button", { name: "Reopen Different Folder", exact: true })
    .waitFor();
  await page.reload();
  await recentFiles.getByText("No recent files", { exact: true }).waitFor();
  await recentFolders
    .getByRole("button", { name: "Clear recent folders", exact: true })
    .click();
  await history.waitFor({ state: "hidden" });
  await page.reload();
  const cleared = await openRecent();
  await cleared
    .getByRole("menuitem", { name: "No recent folders or files", exact: true })
    .waitFor();
  assert.equal(
    await page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const folder = await root.getDirectoryHandle("Different Folder");
      return (await folder.getFileHandle("Different Folder.txt")).kind;
    }),
    "file",
  );

  console.log(
    "Folder restore and recents passed: grant checks, newer folder selection, dirty-close protection, reload after explicit close, history dedupe, permission recovery, folder-scoped recents, and per-category clearing.",
  );
} finally {
  await browser?.close();
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}
