import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { staticPreview } from "../../scripts/static-preview.mjs";
import { chooseMenu, menuItem } from "./menu.mjs";

const server = await staticPreview(0);
const base = "http://127.0.0.1:" + server.address().port;
let browser;
try {
  browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ??
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  const requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) =>
    requests.push([request.method(), request.url()]),
  );
  // The browser dialog is stubbed; the worker uses real local file handles.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "platform", { value: "MacIntel" });
    window.showDirectoryPicker = () => navigator.storage.getDirectory();
    window.showOpenFilePicker = async () => {
      const root = await navigator.storage.getDirectory();
      const nested = await root.getDirectoryHandle("nested");
      window.rustyStandalone = await nested.getFileHandle("existing.txt");
      return [window.rustyStandalone];
    };
    window.showSaveFilePicker = async () =>
      (await navigator.storage.getDirectory()).getFileHandle("new.txt", {
        create: true,
      });
  });
  await page.goto(base);
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const nested = await root.getDirectoryHandle("nested", { create: true });
    window.rustyStandalone = await nested.getFileHandle("existing.txt", {
      create: true,
    });
    const writable = await window.rustyStandalone.createWritable();
    await writable.write("needle on disk\nneedle again\nlast needle");
    await writable.close();
  });

  await page.getByRole("menubar", { name: "Editor menu" }).waitFor();
  assert.equal(
    await page.getByText("Search bytes", { exact: true }).count(),
    0,
  );
  const theme = page.getByRole("button", { name: /^Theme:/ });
  const html = page.locator("html");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForFunction(
    () => document.documentElement.dataset.theme === "dark",
  );
  assert.match(await theme.getAttribute("aria-label"), /^Theme: System\./);
  await theme.click();
  assert.equal(await html.getAttribute("data-theme"), "light");
  await theme.click();
  assert.equal(await html.getAttribute("data-theme"), "dark");
  await theme.click();
  await page.emulateMedia({ colorScheme: "light" });
  await page.waitForFunction(
    () => document.documentElement.dataset.theme === "light",
  );
  assert.equal(
    await page.evaluate(() => localStorage.getItem("rusty.theme")),
    "system",
  );

  const themes = page
    .getByRole("menubar")
    .getByRole("menuitem", { name: "Themes" });
  const palette = (name) =>
    page.getByRole("menuitemradio", { name, exact: true });
  await themes.click();
  assert.equal(await palette("Default").getAttribute("aria-checked"), "true");
  await palette("Catppuccin").click();
  if (await palette("Catppuccin").isVisible())
    await page.keyboard.press("Escape");
  await page.waitForFunction(
    () => document.documentElement.dataset.palette === "catppuccin",
  );
  const primary = () =>
    html.evaluate((root) =>
      getComputedStyle(root).getPropertyValue("--primary").trim(),
    );
  assert.equal(await primary(), "#8839ef");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForFunction(
    () => document.documentElement.dataset.theme === "dark",
  );
  assert.equal(await primary(), "#cba6f7");
  await page.reload();
  await page.waitForFunction(
    () => document.documentElement.dataset.palette === "catppuccin",
  );
  assert.equal(await primary(), "#cba6f7");
  await themes.click();
  assert.equal(
    await palette("Catppuccin").getAttribute("aria-checked"),
    "true",
  );
  await page.keyboard.press("Escape");
  async function selectPalette(label, value) {
    await themes.click();
    await palette(label).click();
    if (await palette(label).isVisible()) await page.keyboard.press("Escape");
    await page.waitForFunction(
      (expected) => document.documentElement.dataset.palette === expected,
      value,
    );
  }
  const background = () =>
    html.evaluate((root) =>
      getComputedStyle(root).getPropertyValue("--background").trim(),
    );
  await selectPalette("Graphite", "graphite");
  assert.equal(await primary(), "#a0a0a0");
  assert.equal(await background(), "#1a1a1a");
  await page.emulateMedia({ colorScheme: "light" });
  await page.waitForFunction(
    () => document.documentElement.dataset.theme === "light",
  );
  assert.equal(await primary(), "#606060");
  await selectPalette("Amber Minimal", "amber-minimal");
  assert.equal(await primary(), "#f59e0b");
  assert.match(await background(), /^#(?:fff|ffffff)$/);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForFunction(
    () => document.documentElement.dataset.theme === "dark",
  );
  assert.equal(await background(), "#171717");
  await selectPalette("Default", "default");
  await page.emulateMedia({ colorScheme: "light" });

  await chooseMenu(page, "File", "Settings");
  const settings = page.getByRole("dialog", { name: "Settings" });
  const memory = settings.getByRole("spinbutton", {
    name: "Max memory consumption (MB)",
  });
  assert.equal(await memory.inputValue(), "100");
  await memory.fill("128");
  await settings.getByRole("button", { name: "Save", exact: true }).click();
  await settings.waitFor({ state: "hidden" });
  assert.equal(
    await page.evaluate(() => localStorage.getItem("rusty.searchMemoryMB")),
    "128",
  );
  await chooseMenu(page, "File", "Settings");
  assert.equal(await memory.inputValue(), "128");
  await memory.fill("96");
  await page.keyboard.press("Escape");
  await settings.waitFor({ state: "hidden" });
  await chooseMenu(page, "File", "Settings");
  assert.equal(await memory.inputValue(), "128");
  await settings.getByRole("button", { name: "Cancel", exact: true }).click();
  await settings.waitFor({ state: "hidden" });

  const edit = page
    .getByRole("menubar")
    .getByRole("menuitem", { name: "Edit", exact: true });
  await edit.focus();
  await page.keyboard.press("ArrowDown");
  const searchWorkspace = page
    .getByRole("menu")
    .getByRole("menuitem", { name: "Search Workspace" });
  await searchWorkspace.waitFor();
  assert.equal(await searchWorkspace.isEnabled(), false);
  assert.match(await searchWorkspace.textContent(), /⇧⌘F/);
  const wordWrap = page.getByRole("menuitemcheckbox", {
    name: "Word Wrap",
    exact: true,
  });
  assert.equal(await wordWrap.getAttribute("aria-checked"), "true");
  assert.equal(await wordWrap.getAttribute("aria-keyshortcuts"), "Alt+Z");
  assert.match(await wordWrap.innerText(), /⌥Z/);
  await page.keyboard.press("Escape");

  const empty = page.locator('[data-slot="empty"]');
  const tree = page.getByRole("complementary", { name: "Workspace files" });
  await empty.getByRole("heading", { name: "Open a file or folder" }).waitFor();
  const wordmark = empty.getByRole("img", { name: "Rusty", exact: true });
  await page.waitForFunction(() =>
    document
      .querySelector('img[alt="Rusty"]')
      ?.getAttribute("src")
      ?.includes("rusty-logo-light"),
  );
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForFunction(() => {
    const img = document.querySelector('img[alt="Rusty"]');
    return (
      img?.getAttribute("src")?.includes("rusty-logo-dark") &&
      img.complete &&
      img.naturalWidth > 0
    );
  });
  const logoBox = await wordmark.boundingBox();
  const folderIcon = await empty
    .locator('[data-slot="empty-icon"]')
    .boundingBox();
  assert(logoBox.y + logoBox.height <= folderIcon.y);
  assert(logoBox.width > logoBox.height);
  assert(Math.abs(logoBox.x - folderIcon.x) < 2);
  const startTitle = await empty
    .getByRole("heading", { name: "Open a file or folder" })
    .boundingBox();
  assert(folderIcon.x + folderIcon.width <= startTitle.x);
  const openFolderBox = await empty
    .getByRole("button", { name: "Open Folder", exact: true })
    .boundingBox();
  assert(Math.abs(folderIcon.x - openFolderBox.x) < 2);

  await page.emulateMedia({ colorScheme: "light" });

  assert.equal(await tree.count(), 0);
  assert(
    await empty
      .getByRole("button", { name: "Open Folder", exact: true })
      .isEnabled(),
  );
  const logo = page.getByRole("button", { name: "About Rusty" });
  await page.waitForFunction(() => {
    const mark = document.querySelector('button[aria-label="About Rusty"] img');
    return mark?.complete && mark.naturalWidth > 0;
  });
  assert.equal(await logo.locator("img").getAttribute("src"), "/app-logo.svg");
  assert.equal(
    await page.locator('link[rel="icon"]').getAttribute("href"),
    "/app-logo.svg",
  );
  assert.equal(
    await page.locator('link[rel="apple-touch-icon"]').getAttribute("href"),
    "/apple-touch-icon.png",
  );
  assert.equal(
    (await page.request.get(base + "/apple-touch-icon.png")).ok(),
    true,
  );
  const fileMenu = page
    .getByRole("menubar")
    .getByRole("menuitem", { name: "File" });
  assert((await logo.boundingBox()).x < (await fileMenu.boundingBox()).x);
  await logo.click();
  await page
    .getByText("A local file editor powered by Rust.", { exact: false })
    .waitFor();
  await page.keyboard.press("Escape");

  await empty.getByRole("button", { name: "Open File", exact: true }).click();
  const editor = page.getByRole("textbox", { name: "File contents" });
  await editor.getByText("needle on disk").waitFor();
  assert.equal(
    await page
      .getByRole("button", { name: "Find in file", exact: true })
      .count(),
    0,
  );
  const findAction = await menuItem(page, "Edit", "Search File");
  assert.match(await findAction.textContent(), /⌘F/);
  await findAction.click();
  const find = page.getByRole("region", { name: "Find in existing.txt" });
  await find.getByRole("searchbox").waitFor();
  assert.equal(await find.getByRole("heading").count(), 0);
  const region = await page
    .getByRole("region", { name: "Editor", exact: true })
    .boundingBox();
  const popover = await find.boundingBox();
  assert(popover.width < region.width / 2);
  assert(region.x + region.width - (popover.x + popover.width) < 24);
  assert(popover.y - region.y < 64);
  await find.getByRole("searchbox").fill("needle");
  await find.getByText("3 matches", { exact: true }).waitFor();
  const searchBox = find.getByRole("searchbox");
  for (const [key, line] of [
    ["Enter", 1],
    ["Enter", 2],
    ["Enter", 3],
    ["Enter", 1],
    ["Shift+Enter", 3],
    ["Shift+Enter", 2],
  ]) {
    await page.keyboard.press(key);
    await page.getByText(new RegExp("Ln " + line + ", Col ")).waitFor();
    assert.equal(
      await searchBox.evaluate((input) => document.activeElement === input),
      true,
    );
  }
  await page.keyboard.press("Escape");
  await find.waitFor({ state: "hidden" });
  await editor.fill("standalone save");
  await chooseMenu(page, "File", "Save");
  await page
    .getByText("Unsaved changes", { exact: true })
    .waitFor({ state: "hidden" });
  assert.equal(
    await page.evaluate(async () =>
      (await window.rustyStandalone.getFile()).text(),
    ),
    "standalone save",
  );

  await chooseMenu(page, "File", "Open Folder");
  const folder = tree.getByRole("button", { name: "nested" });
  await folder.waitFor();
  const gutter = page.getByRole("separator", { name: "Resize Explorer" });
  const width = async () => (await tree.boundingBox()).width;
  const beforeWidth = await width();
  const rail = await gutter.boundingBox();
  await page.mouse.move(rail.x + rail.width / 2, rail.y + rail.height / 2);
  await page.mouse.down();
  await page.mouse.move(rail.x + 96, rail.y + rail.height / 2, { steps: 8 });
  await page.mouse.up();
  assert((await width()) > beforeWidth + 50);
  const resizedWidth = await width();
  await gutter.focus();
  await page.keyboard.press("ArrowLeft");
  assert((await width()) < resizedWidth);
  assert.equal(await folder.getAttribute("aria-expanded"), "false");
  assert.equal(await folder.locator('[data-folder-icon="closed"]').count(), 1);
  assert.equal(
    await folder.evaluate((node) => getComputedStyle(node).fontWeight),
    "400",
  );
  await folder.click();
  if (process.env.RUSTY_SCREENSHOT_PREFIX) {
    await menuItem(page, "File", "Open Folder");
    await page.screenshot({
      path: process.env.RUSTY_SCREENSHOT_PREFIX + "-file-menu.png",
      animations: "disabled",
    });
    await page.keyboard.press("Escape");
  }
  assert.equal(await folder.getAttribute("aria-expanded"), "true");
  assert.equal(await folder.locator('[data-folder-icon="open"]').count(), 1);
  const existing = tree.getByRole("button", { name: "existing.txt" });
  await existing.waitFor();
  await folder.click();
  await existing.waitFor({ state: "hidden" });
  await chooseMenu(page, "File", "New File");
  await tree.getByRole("button", { name: "new.txt" }).waitFor();
  await page
    .getByRole("navigation", { name: "Open files" })
    .getByRole("button", { name: "new.txt", exact: true })
    .waitFor();
  await editor.fill("new file content");
  await chooseMenu(page, "File", "Save");
  await page
    .getByText("Unsaved changes", { exact: true })
    .waitFor({ state: "hidden" });
  assert.equal(
    await page.evaluate(async () =>
      (
        await (
          await (
            await navigator.storage.getDirectory()
          ).getFileHandle("new.txt")
        ).getFile()
      ).text(),
    ),
    "new file content",
  );

  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    for (const [name, source] of [
      ["example.rs", '// Example\nfn greet() { let greeting = "hello"; }'],
      ["example.ts", "const answer: number = 42;"],
      ["example.txt", "const plain: number = 7;"],
    ]) {
      const file = await root.getFileHandle(name, { create: true });
      const writer = await file.createWritable();
      await writer.write(source);
      await writer.close();
    }
  });
  await tree.getByRole("button", { name: "Explorer actions" }).click();
  const explorerActions = page.getByRole("menu", { name: "Explorer actions" });
  await explorerActions
    .getByRole("menuitem", { name: "Refresh Files", exact: true })
    .click();
  await tree.getByRole("button", { name: "example.rs", exact: true }).click();
  const token = (pattern) =>
    editor.locator(".cm-line span").filter({ hasText: pattern });
  const tokenColor = (pattern) =>
    token(pattern).evaluate((node) => getComputedStyle(node).color);
  await token(/^fn$/).waitFor();
  await token(/Example/).waitFor();
  assert.equal(await tokenColor(/^fn$/), "rgb(119, 0, 136)");
  assert.equal(await tokenColor(/hello/), "rgb(170, 17, 17)");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForFunction(
    () => document.documentElement.dataset.theme === "dark",
  );
  await page.waitForFunction(() =>
    [...document.querySelectorAll(".cm-line span")].some(
      (node) =>
        node.textContent === "fn" &&
        getComputedStyle(node).color === "rgb(198, 120, 221)",
    ),
  );
  assert.equal(await tokenColor(/hello/), "rgb(152, 195, 121)");
  async function verifySyntax(tokenText, color) {
    await page.waitForFunction(
      ([text, expected]) =>
        [...document.querySelectorAll(".cm-line span")].some(
          (node) =>
            node.textContent === text &&
            getComputedStyle(node).color === expected,
        ),
      [tokenText, color],
    );
  }
  for (const [label, value, darkColor, lightColor] of [
    ["Catppuccin", "catppuccin", "rgb(203, 166, 247)", "rgb(136, 57, 239)"],
    ["Graphite", "graphite", "rgb(255, 123, 114)", "rgb(215, 58, 73)"],
    ["Amber Minimal", "amber-minimal", "rgb(133, 153, 0)", "rgb(133, 153, 0)"],
  ]) {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForFunction(
      () => document.documentElement.dataset.theme === "dark",
    );
    await selectPalette(label, value);
    await verifySyntax("fn", darkColor);
    if (value === "amber-minimal")
      await verifySyntax("// Example", "rgb(88, 110, 117)");
    await page.emulateMedia({ colorScheme: "light" });
    await page.waitForFunction(
      () => document.documentElement.dataset.theme === "light",
    );
    await verifySyntax("fn", lightColor);
    if (value === "amber-minimal")
      await verifySyntax("// Example", "rgb(147, 161, 161)");
  }
  await selectPalette("Default", "default");

  await page.emulateMedia({ colorScheme: "light" });
  await tree.getByRole("button", { name: "example.ts", exact: true }).click();
  await token(/^const$/).waitFor();
  await token(/^42$/).waitFor();
  await tree.getByRole("button", { name: "example.txt", exact: true }).click();
  await editor.getByText("const plain: number = 7;", { exact: true }).waitFor();
  assert.equal(await editor.locator(".cm-line span").count(), 0);
  const tabs = page.getByRole("navigation", { name: "Open files" });
  await tabs.getByRole("button", { name: "example.ts", exact: true }).click();
  await editor.fill("const changed = 77;");
  await page.getByText("Unsaved changes", { exact: true }).waitFor();
  const keep = tabs.getByRole("button", { name: "example.rs", exact: true });
  const tabMenu = page.getByRole("menu", { name: "Actions for example.rs" });
  const closeOthers = tabMenu.getByRole("menuitem", {
    name: "Close Others",
    exact: true,
  });
  await keep.click({ button: "right" });
  page.once("dialog", (dialog) => dialog.dismiss());
  await closeOthers.click();
  assert.equal(
    await tabs.getByRole("button", { name: /example\.ts •/ }).count(),
    1,
  );
  await keep.click({ button: "right" });
  page.once("dialog", (dialog) => dialog.accept());
  await closeOthers.click();
  await tabs
    .getByRole("button", { name: /example\.ts/ })
    .waitFor({ state: "hidden" });
  assert.equal(await keep.getAttribute("aria-current"), "page");
  await keep.click({ button: "right" });
  assert.equal(await closeOthers.isEnabled(), false);
  await tabMenu.getByRole("menuitem", { name: "Close", exact: true }).click();
  await keep.waitFor({ state: "hidden" });
  const longLine = "A long line that needs to wrap across the editor. "
    .repeat(32)
    .trim();
  await page.evaluate(async (text) => {
    const root = await navigator.storage.getDirectory();
    const file = await root.getFileHandle("wrapping.txt", { create: true });
    const writable = await file.createWritable();
    await writable.write(text);
    await writable.close();
  }, longLine);
  await tree.getByRole("button", { name: "Explorer actions" }).click();
  await page
    .getByRole("menuitem", { name: "Refresh Files", exact: true })
    .click();
  await tree.getByRole("button", { name: "wrapping.txt", exact: true }).click();
  const line = editor.locator(".cm-line").first();
  await line.waitFor();
  const wrappedHeight = (await line.boundingBox()).height;
  await edit.click();
  await wordWrap.waitFor();
  const hints = await page
    .getByRole("menu")
    .locator("kbd")
    .evaluateAll((labels) =>
      labels.map((label) => {
        const row = label.closest("[role^=menuitem]");
        const style = getComputedStyle(label);
        return {
          text: label.textContent,
          font: style.fontFamily,
          menuFont: getComputedStyle(row).fontFamily,
          spacing: parseFloat(style.letterSpacing),
          right: label.getBoundingClientRect().right,
        };
      }),
    );
  assert.equal(hints.length, 3);
  assert.equal(hints[0].text, "⌘F");
  assert.match(hints[1].text, /^⇧⌘F/);
  assert.equal(hints[2].text, "⌥Z");
  assert(
    hints.every(
      ({ font, menuFont, spacing }) => font === menuFont && spacing > 0,
    ),
  );
  assert(hints.every(({ right }) => Math.abs(right - hints[0].right) < 1));
  assert.equal(await wordWrap.getAttribute("aria-checked"), "true");
  await wordWrap.click();
  await page.waitForFunction(() => {
    const content = document.querySelector(".cm-content");
    const scroller = document.querySelector(".cm-scroller");
    return (
      content &&
      scroller &&
      !content.classList.contains("cm-lineWrapping") &&
      scroller.scrollWidth > scroller.clientWidth
    );
  });
  assert((await line.boundingBox()).height < wrappedHeight);
  assert.equal(await line.innerText(), longLine);
  assert.equal(
    await page.getByText("Unsaved changes", { exact: true }).count(),
    0,
  );

  await page.reload();
  await edit.click();
  assert.equal(await wordWrap.getAttribute("aria-checked"), "false");
  await page.keyboard.press("Escape");
  if (!(await tree.isVisible())) await chooseMenu(page, "File", "Open Folder");
  await tree.getByRole("button", { name: "wrapping.txt", exact: true }).click();
  await line.waitFor();
  assert((await line.boundingBox()).height < wrappedHeight);
  await editor.focus();
  const optionZ = () =>
    editor.evaluate((element) =>
      element.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Ω",
          code: "KeyZ",
          altKey: true,
          bubbles: true,
          cancelable: true,
        }),
      ),
    );
  assert.equal(
    await optionZ(),
    false,
    "Option+Z must not type Ω into the file",
  );
  await page.waitForFunction(() =>
    document.querySelector(".cm-content.cm-lineWrapping"),
  );
  assert((await line.boundingBox()).height > 30);
  await editor.press("Alt+z");
  await page.waitForFunction(
    () => localStorage.getItem("rusty.wordWrap") === "false",
  );
  assert.equal(await line.innerText(), longLine);
  assert.deepEqual(errors, []);
  assert(
    requests.every(([method, url]) => method === "GET" && url.startsWith(base)),
  );
  assert(requests.some(([, url]) => /\.wasm(?:$|\?)/.test(url)));
  console.log(
    "Browser smoke passed: File and Edit menus, shortcuts, standalone editing and save, new file, Explorer disclosure and icons, persisted word wrap, no uploads.",
  );
} finally {
  await browser?.close();
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}
