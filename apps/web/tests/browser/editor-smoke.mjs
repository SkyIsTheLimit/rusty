import { chooseMenu, menuItem } from "./menu.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { staticPreview } from "../../scripts/static-preview.mjs";

const executablePath =
  process.env.CHROME_PATH ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const base = "http://127.0.0.1:4178";
const server = await staticPreview(4178);
let browser;
try {
  browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [],
    operations = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) =>
    operations.push([request.method(), request.url()]),
  );
  // Stub only the native OS dialog selection; directory/file handles and reads/writes are genuine OPFS.
  await page.addInitScript(() => {
    const postMessage = Worker.prototype.postMessage;
    window.fileFilterQueries = [];
    Worker.prototype.postMessage = function (data, ...options) {
      if (data?.kind === "start" && data.mode === "files") {
        window.fileFilterQueries.push(data.query);
        if (window.holdFileFilter) {
          window.finishFileFilter = () =>
            postMessage.call(this, data, ...options);
          return;
        }
      }
      return postMessage.call(this, data, ...options);
    };
    window.showDirectoryPicker = async ({ mode }) => {
      if (window.abortTestPicker)
        throw new DOMException("Canceled", "AbortError");
      if (mode !== "readwrite") throw new Error("Expected writable selection.");
      if (window.delayTestPicker) {
        await new Promise((resolve) => {
          window.finishRustyPicker = resolve;
        });
      }
      return navigator.storage.getDirectory();
    };
  });
  await page.goto(base);
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const folder = await (
      await root.getDirectoryHandle("src", { create: true })
    ).getDirectoryHandle("nested", { create: true });
    const file = await folder.getFileHandle("native.txt", { create: true });
    const stream = await file.createWritable();
    await stream.write("\uFEFFtop\r\nbottom\r\n");
    await stream.close();
    window.nativeTestFile = file;
    const peer = await root.getFileHandle("peer.md", { create: true });
    const second = await peer.createWritable();
    await second.write("# header\nneedle on disk");
    await second.close();
    const many = await root.getFileHandle("many.txt", { create: true });
    const bulk = await many.createWritable();
    await bulk.write(
      Array.from({ length: 75 }, (_, i) => `scrollprobe ${i + 1}`).join("\n"),
    );
    await bulk.close();
  });

  const open = () => chooseMenu(page, "File", "Open Folder");
  await open();
  const tree = page.getByRole("complementary", { name: "Workspace files" });
  for (const name of ["src", "nested", "native.txt"])
    await tree.getByRole("button", { name, exact: true }).click();
  async function setTheme(mode) {
    const button = page.getByRole("button", { name: /^Theme:/ });
    for (let step = 0; step < 3; step++) {
      if (
        (await button.getAttribute("aria-label")).startsWith(
          "Theme: " + mode + ".",
        )
      )
        return;
      await button.click();
    }
    throw new Error("Theme cycle did not reach " + mode);
  }
  async function verifyEditorColors(mode) {
    await setTheme(mode);
    await page.getByRole("textbox", { name: "File contents" }).focus();
    await page.locator(".cm-cursor").first().waitFor({ state: "attached" });
    await page.waitForFunction(
      (mode) => document.documentElement.dataset.theme === mode.toLowerCase(),
      mode,
    );
    const values = await page.evaluate(() => {
      const reference = document.createElement("span");
      document.body.appendChild(reference);
      try {
        return [
          [".cm-activeLine", "backgroundColor", "--accent"],
          [".cm-gutters", "backgroundColor", "--card"],
          [".cm-gutters", "color", "--muted-foreground"],
          [".cm-activeLineGutter", "backgroundColor", "--accent"],
          [".cm-cursor", "borderLeftColor", "--foreground"],
        ].map(([selector, property, token]) => {
          reference.style[property] = `var(${token})`;
          return {
            selector,
            property,
            actual: getComputedStyle(document.querySelector(selector))[
              property
            ],
            expected: getComputedStyle(reference)[property],
          };
        });
      } finally {
        reference.remove();
      }
    });
    for (const { selector, property, actual, expected } of values) {
      assert.equal(actual, expected, `${mode}: ${selector} ${property}`);
    }
  }
  const editor = page.getByRole("textbox", { name: "File contents" });
  await editor.getByText("bottom", { exact: true }).waitFor();

  async function choosePalette(name) {
    await page.getByRole("menuitem", { name: "Themes", exact: true }).click();
    const option = page.getByRole("menuitemradio", { name, exact: true });
    await option.click();
    if (await option.isVisible()) await page.keyboard.press("Escape");
  }

  await choosePalette("Catppuccin");
  const tabs = page.getByRole("navigation", { name: "Open files" });
  const selectedTab = tabs.getByRole("button", {
    name: "native.txt",
    exact: true,
  });
  const closeTab = tabs.getByRole("button", { name: "Close native.txt" });
  const selectedFile = tree.getByRole("button", {
    name: "native.txt",
    exact: true,
  });
  for (const [mode, accent] of [
    ["Dark", "rgb(137, 220, 235)"],
    ["Light", "rgb(4, 165, 229)"],
  ]) {
    await setTheme(mode);
    await page.waitForFunction(
      (mode) => document.documentElement.dataset.theme === mode,
      mode.toLowerCase(),
    );
    for (const button of [selectedTab, closeTab, selectedFile]) {
      await button.hover();
      await button.evaluate(async (element) => {
        await Promise.all(
          element.getAnimations().map((animation) => animation.finished),
        );
      });
      assert.deepEqual(
        await button.evaluate((element) => [
          getComputedStyle(element).color,
          getComputedStyle(element.closest("[data-active]") ?? element)
            .backgroundColor,
          getComputedStyle(element.querySelector("svg") ?? element).color,
        ]),
        ["rgb(30, 30, 46)", accent, "rgb(30, 30, 46)"],
        `${mode}: selected tab and file controls pair the accent with readable text`,
      );
    }
  }
  await choosePalette("Default");
  await verifyEditorColors("Dark");
  await verifyEditorColors("Light");
  await editor.fill("changed\nneedle in draft");
  await page.getByText("Unsaved changes", { exact: true }).waitFor();
  await page.getByText(/UTF-8 BOM/).waitFor();
  await page.keyboard.press("Control+f");
  const find = page.getByRole("region", { name: "Find in native.txt" });
  await find.getByRole("searchbox").fill("needle");
  await find.getByRole("button", { name: "Next", exact: true }).click();
  await find.getByRole("button", { name: "Close Find" }).click();

  await page.keyboard.press("Control+Shift+f");
  let search = page.getByRole("complementary", { name: "Workspace Search" });
  await search.getByRole("searchbox").fill("needle");
  await search.getByText("2 matches", { exact: true }).waitFor();
  if (process.env.RUSTY_SCREENSHOT_PREFIX) {
    await page.screenshot({
      path: `${process.env.RUSTY_SCREENSHOT_PREFIX}-light.png`,
    });
    await setTheme("Dark");
    await page.screenshot({
      path: `${process.env.RUSTY_SCREENSHOT_PREFIX}-dark.png`,
    });
    await setTheme("Light");
  }
  await search.getByRole("button", { name: /peer\.md:2/ }).click();
  await editor.getByText("needle on disk", { exact: true }).waitFor();
  await search.getByRole("button", { name: /native\.txt:2/ }).click();
  await editor.getByText("needle in draft", { exact: true }).waitFor();
  await page.getByText(/Ln 2, Col 1/).waitFor();
  await search.getByRole("searchbox").fill("scrollprobe");
  await search.getByText("75 matches", { exact: true }).waitFor();
  const pane = await search.evaluate((element) => {
    const results = element.querySelector("ul");
    const footer = document.querySelector("footer");
    results.scrollTop = 320;
    return {
      bottomGap:
        footer.getBoundingClientRect().top -
        element.getBoundingClientRect().bottom,
      scrollTop: results.scrollTop,
      pageScroll: scrollY,
      headingWeight: getComputedStyle(element.querySelector("h2")).fontWeight,
    };
  });
  assert.equal(pane.bottomGap, 0);
  assert(pane.scrollTop > 0);
  assert.equal(pane.pageScroll, 0);
  assert.equal(pane.headingWeight, "400");
  await search.getByRole("button", { name: "Close workspace search" }).click();

  await setTheme("Dark");
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  const filterButton = tree.getByRole("button", {
    name: "Find file",
    exact: true,
  });
  await filterButton.click();
  const fileFilter = tree.getByRole("searchbox", { name: "Filter files" });
  await fileFilter.waitFor();
  assert.equal(
    await fileFilter.evaluate((input) => document.activeElement === input),
    true,
  );
  assert.equal(await filterButton.getAttribute("aria-expanded"), "true");
  assert.equal(
    await page
      .getByRole("complementary", { name: "Find file", exact: true })
      .count(),
    0,
  );

  const spinner = tree.getByRole("status", { name: "Searching files" });
  const clearFilter = tree.getByRole("button", { name: "Clear file filter" });
  const nativeResult = tree.getByRole("button", {
    name: "native.txt",
    exact: true,
  });
  await page.evaluate(() => {
    window.holdFileFilter = true;
  });
  await fileFilter.fill("NATIVE");
  await spinner.waitFor();
  const spinnerBox = await spinner.boundingBox();
  const clearBox = await clearFilter.boundingBox();
  const inputBox = await fileFilter.boundingBox();
  assert(spinnerBox.x + spinnerBox.width < clearBox.x);
  assert(
    spinnerBox.x >= inputBox.x &&
      clearBox.x + clearBox.width <= inputBox.x + inputBox.width,
  );
  assert.equal(
    await tree.getByRole("button", { name: "peer.md", exact: true }).count(),
    1,
  );
  await page.waitForFunction(
    () => typeof window.finishFileFilter === "function",
  );
  await page.evaluate(() => {
    window.holdFileFilter = false;
    window.finishFileFilter();
    delete window.finishFileFilter;
  });
  await spinner.waitFor({ state: "hidden" });
  await nativeResult.locator("mark").waitFor();
  for (const name of ["src", "nested"]) {
    assert.equal(
      await tree
        .getByRole("button", { name, exact: true })
        .getAttribute("aria-expanded"),
      "true",
    );
  }
  assert.equal(
    await tree.getByRole("button", { name: "peer.md", exact: true }).count(),
    0,
  );
  assert.equal(await nativeResult.locator("mark").innerText(), "native");
  assert.equal(
    await nativeResult
      .locator("mark")
      .evaluate((mark) => getComputedStyle(mark).backgroundColor),
    "rgb(250, 204, 21)",
  );
  assert.equal(
    await tree
      .getByRole("button", { name: "nested", exact: true })
      .locator("mark")
      .count(),
    0,
  );
  await fileFilter.fill("  nAtIvE  ");
  assert.equal(await fileFilter.getAttribute("aria-busy"), "false");
  await fileFilter.fill("TED/NAT");
  const nestedResult = tree.getByRole("button", {
    name: "nested",
    exact: true,
  });
  await nestedResult.locator("mark").waitFor();
  assert.equal(await nestedResult.locator("mark").innerText(), "ted");
  assert.equal(await nativeResult.locator("mark").innerText(), "nat");
  await fileFilter.fill("native");
  await nativeResult.locator("mark").waitFor();
  assert.equal(await fileFilter.getAttribute("aria-busy"), "false");
  assert.deepEqual(await page.evaluate(() => window.fileFilterQueries), [
    "native",
    "ted/nat",
  ]);
  await fileFilter.fill("zz-no-such-file");
  await tree.getByText("No matching files", { exact: true }).waitFor();
  assert.equal(
    await tree.getByRole("button", { name: "native.txt", exact: true }).count(),
    0,
  );
  await fileFilter.fill("peer");
  await tree.getByRole("button", { name: "peer.md", exact: true }).click();
  await editor.getByText("needle on disk", { exact: true }).waitFor();
  await clearFilter.click();
  assert.equal(await fileFilter.inputValue(), "");
  await tree.getByRole("button", { name: "native.txt", exact: true }).waitFor();
  await fileFilter.press("Escape");
  await fileFilter.waitFor({ state: "hidden" });
  assert.equal(await filterButton.getAttribute("aria-expanded"), "false");
  assert.equal(
    await filterButton.evaluate((button) => document.activeElement === button),
    true,
  );
  await tree.getByRole("button", { name: "native.txt", exact: true }).waitFor();
  assert.equal(await tree.locator("mark").count(), 0);
  await page
    .getByRole("navigation", { name: "Open files" })
    .getByRole("button", { name: /native\.txt •/ })
    .click();
  await page.keyboard.press("Meta+Shift+f");
  await page
    .getByRole("complementary", { name: "Workspace Search" })
    .getByRole("searchbox")
    .waitFor();
  await page.keyboard.press("Escape");
  await setTheme("Light");

  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "Close native.txt" }).click();
  await editor.getByText("needle in draft", { exact: true }).waitFor();
  await page.evaluate(() => {
    window.abortTestPicker = true;
  });
  page.once("dialog", (dialog) => dialog.accept());
  await open();
  await editor.getByText("needle in draft", { exact: true }).waitFor();

  const save = () => chooseMenu(page, "File", "Save");
  const unsaved = page.getByText("Unsaved changes", { exact: true });
  const dirtyTab = page
    .getByRole("navigation", { name: "Open files" })
    .getByRole("button", { name: /native\.txt •/ });
  await page.evaluate(() => {
    // Delay the save command until the next edit and check its captured revision.
    const original = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (data, ...args) {
      if (data?.command?.kind === "save") {
        Worker.prototype.postMessage = original;
        window.finishRustySave = () => original.call(this, data, ...args);
        return;
      }
      return original.call(this, data, ...args);
    };
  });
  await save();
  await page.waitForFunction(
    () => typeof window.finishRustySave === "function",
  );
  await editor.fill("revision after the save request");
  await page.evaluate(() => window.finishRustySave());
  const saveAfterWrite = await menuItem(page, "File", "Save");
  await saveAfterWrite
    .and(page.locator(':not([aria-disabled="true"])'))
    .waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await unsaved.isVisible(), true);
  assert.equal(await dirtyTab.isVisible(), true);
  assert.equal(
    await page.evaluate(async () =>
      new TextDecoder("utf-8", { ignoreBOM: true }).decode(
        await (await window.nativeTestFile.getFile()).arrayBuffer(),
      ),
    ),
    "\uFEFFchanged\r\nneedle in draft",
  );
  await save();
  await unsaved.waitFor({ state: "hidden" });
  await dirtyTab.waitFor({ state: "hidden" });
  assert.equal(await page.getByText(/Saved native\.txt to disk/i).count(), 0);
  assert.equal(
    await page.evaluate(async () =>
      new TextDecoder("utf8", { ignoreBOM: true }).decode(
        await (await window.nativeTestFile.getFile()).arrayBuffer(),
      ),
    ),
    "\uFEFFrevision after the save request",
  );
  assert.equal(await (await menuItem(page, "File", "Save")).isEnabled(), false);
  await page.keyboard.press("Escape");

  // A folder selection can finish after an edit to the old workspace.
  await page.evaluate(() => {
    window.abortTestPicker = false;
    window.delayTestPicker = true;
  });
  await open();
  await page.waitForFunction(
    () => typeof window.finishRustyPicker === "function",
  );
  assert.equal(
    await (await menuItem(page, "File", "Open Folder")).isEnabled(),
    false,
  );
  await page.keyboard.press("Escape");
  await editor.fill("edited while opening a folder");
  await page.evaluate(() => window.finishRustyPicker());
  await page
    .locator("[data-sonner-toaster]")
    .getByText(/current workspace changed/)
    .waitFor();
  await editor
    .getByText("edited while opening a folder", { exact: true })
    .waitFor();
  assert.equal(await unsaved.isVisible(), true);

  await editor.fill("still mine");
  await page.evaluate(async () => {
    const stream = await window.nativeTestFile.createWritable();
    await stream.write("external");
    await stream.close();
  });
  await save();
  await page
    .locator("[data-sonner-toaster]")
    .getByText(/changed outside Rusty/)
    .waitFor();
  assert.equal(
    await page.evaluate(async () =>
      (await window.nativeTestFile.getFile()).text(),
    ),
    "external",
  );
  await editor.getByText("still mine", { exact: true }).waitFor();
  assert.equal(await unsaved.isVisible(), true);
  assert.equal(await dirtyTab.isVisible(), true);

  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    await root.getFileHandle("external-new.md", { create: true });
  });
  await tree.getByRole("button", { name: "Explorer actions" }).click();
  const explorerActions = page.getByRole("menu", { name: "Explorer actions" });
  await explorerActions
    .getByRole("menuitem", { name: "Refresh Files", exact: true })
    .click();
  await tree
    .getByRole("button", { name: "external-new.md", exact: true })
    .waitFor();
  await editor.getByText("still mine", { exact: true }).waitFor();
  assert.equal(await dirtyTab.isVisible(), true);
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const write = async (dir, name, text) => {
      const handle = await dir.getFileHandle(name, { create: true });
      const stream = await handle.createWritable();
      await stream.write(text);
      await stream.close();
    };
    await write(
      root,
      ".gitignore",
      "*.cache\n!keep.cache\nignored/\nzzz-ignored/\n.hidden-log\nrules/*.txt\n",
    );
    await write(root, "hide.cache", "");
    await write(root, "keep.cache", "");
    await write(root, ".hidden-log", "");
    await root.getDirectoryHandle("aaa-folder", { create: true });
    await root.getDirectoryHandle("zzz-ignored", { create: true });
    const hidden = await root.getDirectoryHandle(".settings", { create: true });
    await write(hidden, "prefs.txt", "");
    const ignored = await root.getDirectoryHandle("ignored", { create: true });
    await write(ignored, ".gitignore", "!child.txt\n");
    await write(ignored, "child.txt", "");
    const rules = await root.getDirectoryHandle("rules", { create: true });
    await write(rules, ".gitignore", "!kept.txt\n");
    await write(rules, "kept.txt", "");
    await write(rules, "omit.txt", "");
  });
  async function assertShade(name, percentage) {
    const item = tree.getByRole("button", { name, exact: true });
    await item
      .locator(`span[class~="text-foreground/${percentage}"]`)
      .waitFor();
  }
  const actions = tree.getByRole("button", { name: "Explorer actions" });
  const respectIgnore = explorerActions.getByRole("menuitemcheckbox", {
    name: "Respect .gitignore",
  });
  await actions.click();
  assert.equal(await respectIgnore.getAttribute("aria-checked"), "true");
  assert.equal(await explorerActions.getByRole("separator").count(), 1);
  await explorerActions
    .getByRole("menuitem", { name: "Refresh Files", exact: true })
    .click();
  await assertShade("hide.cache", 25);
  await assertShade("keep.cache", 75);
  await assertShade(".settings", 50);
  await assertShade("ignored", 25);
  await assertShade(".hidden-log", 25);
  const rootOrder = () =>
    tree
      .locator(":scope > div > ul > li > button")
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute("aria-label")),
      );
  const names = await rootOrder();
  for (const [a, b] of [
    [".settings", "ignored"],
    ["ignored", "zzz-ignored"],
    ["zzz-ignored", "aaa-folder"],
    ["src", ".gitignore"],
    [".hidden-log", "hide.cache"],
    ["hide.cache", "external-new.md"],
    ["external-new.md", "keep.cache"],
  ]) {
    assert(
      names.includes(a) &&
        names.includes(b) &&
        names.indexOf(a) < names.indexOf(b),
      `${a} should precede ${b}: ${names}`,
    );
  }
  for (const name of [".settings", "ignored", "rules"]) {
    await tree.getByRole("button", { name, exact: true }).click();
  }
  await assertShade("prefs.txt", 50);
  await assertShade("child.txt", 25);
  await assertShade("kept.txt", 75);
  await assertShade("omit.txt", 25);

  await filterButton.click();
  await fileFilter.fill("ignored/child");
  await assertShade("child.txt", 25);
  await actions.click();
  await respectIgnore.click();
  await assertShade("child.txt", 75);
  await page.waitForFunction(
    () => localStorage.getItem("rusty.respectGitignore") === "false",
  );
  await fileFilter.press("Escape");
  const withoutIgnore = await rootOrder();
  assert(
    withoutIgnore.indexOf("aaa-folder") < withoutIgnore.indexOf("zzz-ignored"),
  );
  assert(
    withoutIgnore.indexOf("external-new.md") <
      withoutIgnore.indexOf("hide.cache"),
  );
  await assertShade("prefs.txt", 50);
  await assertShade("hide.cache", 75);

  const reloaded = await context.newPage();
  await reloaded.goto(base);
  await reloaded.getByRole("button", { name: "Explorer actions" }).click();
  assert.equal(
    await reloaded
      .getByRole("menuitemcheckbox", { name: "Respect .gitignore" })
      .getAttribute("aria-checked"),
    "false",
  );
  await reloaded.close();
  assert.deepEqual(errors, []);
  assert(
    operations.every(
      ([method, url]) =>
        method === "GET" && (url.startsWith(base) || url.startsWith("blob:")),
    ),
  );
  const unsupported = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  await unsupported.addInitScript(() => {
    for (const picker of [
      "showDirectoryPicker",
      "showOpenFilePicker",
      "showSaveFilePicker",
    ]) {
      Object.defineProperty(window, picker, { value: undefined });
    }
  });
  await unsupported.goto(base);
  const unsupportedHeading = unsupported.getByRole("heading", {
    name: "This browser isn’t supported",
  });
  await unsupportedHeading.waitFor();
  await unsupported.getByText(/Try desktop Chrome or Microsoft Edge/).waitFor();
  assert.equal(await unsupported.getByRole("menubar").count(), 0);
  assert.equal(await unsupported.getByRole("complementary").count(), 0);
  assert.equal(await unsupported.getByRole("button").count(), 0);
  const centered = await unsupportedHeading.boundingBox();
  assert(Math.abs(centered.x + centered.width / 2 - 195) < 2);
  assert(Math.abs(centered.y + centered.height / 2 - 422) < 32);
  console.log(
    "Editor smoke: native-only OPFS editing, themes, both search shortcuts, workspace disk/draft results and jump, recursive live Explorer filter, persisted .gitignore styling and ordering, cancel, BOM/CRLF save and conflict guard, unsupported state, no uploads. OS chooser stubbed.",
  );
} finally {
  await browser?.close();
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}
