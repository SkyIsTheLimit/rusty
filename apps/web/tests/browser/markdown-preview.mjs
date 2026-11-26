import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { staticPreview } from "../../scripts/static-preview.mjs";
import { chooseMenu } from "./menu.mjs";

const server = await staticPreview(0);
const origin = "http://127.0.0.1:" + server.address().port;
let browser;
try {
  browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ??
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  await page.addInitScript(() => {
    window.showDirectoryPicker = () => navigator.storage.getDirectory();
  });
  const unexpectedRequests = [];
  page.on("request", (request) => {
    if (
      /^https?:/i.test(request.url()) &&
      !request.url().startsWith(origin + "/")
    ) {
      unexpectedRequests.push(request.url());
    }
  });
  await page.goto(origin);
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    for (const name of ["Guide.MD", "Plain.txt"]) {
      await root.getFileHandle(name, { create: true });
    }
  });
  await chooseMenu(page, "File", "Open Folder");
  const tree = page.getByRole("complementary", { name: "Workspace files" });
  const editor = page.getByRole("textbox", { name: "File contents" });
  const preview = page.getByRole("article", { name: "Rendered Markdown" });
  const switcher = page.getByRole("switch", { name: "Show Rendered" });
  const draft = [
    "# Unsaved guide",
    "",
    "Use `pnpm dev` locally.",
    "",
    "> Files stay on this device.",
    "",
    "| Kind | Value |",
    "| --- | --- |",
    "| Sample | yes |",
    "",
    "```js",
    "const answer = 42;",
    "```",
    "",
    "![Image](https://example.invalid/image.png)",
    "",
    '<section aria-label="raw markup">An ignored tag</section>',
    "",
    "[Filtered URL](data:text/plain,hello)",
    "",
    "[Documentation](https://example.invalid/docs)",
  ].join("\n");

  await tree.getByRole("button", { name: "Guide.MD", exact: true }).click();
  await editor.fill(draft);
  assert.equal(await switcher.getAttribute("aria-checked"), "false");
  const controls = page.locator('[data-slot="markdown-preview-control"]');
  const info = await controls.boundingBox();
  const pane = await page
    .getByRole("region", { name: "Editor", exact: true })
    .boundingBox();
  assert(info.width < pane.width / 2);
  assert(pane.x + pane.width - (info.x + info.width) < 24);

  await switcher.click();
  await preview.getByRole("heading", { name: "Unsaved guide" }).waitFor();
  const typography = await preview.evaluate(async (article) => {
    await document.fonts.ready;
    const sample = document.createElement("div");
    sample.className = "max-w-prose";
    sample.style.font = getComputedStyle(article).font;
    document.body.append(sample);
    try {
      return {
        applied: article.classList.contains("prose"),
        maxWidth: getComputedStyle(article).maxWidth,
        expectedWidth: getComputedStyle(sample).maxWidth,
        width: article.getBoundingClientRect().width,
        headingSize: parseFloat(
          getComputedStyle(article.querySelector("h1")).fontSize,
        ),
        bodySize: parseFloat(getComputedStyle(article).fontSize),
        fontLoaded: [...document.fonts].some(
          ({ family, status }) =>
            family.includes("Atkinson Hyperlegible Next") &&
            status === "loaded",
        ),
        codeFamily: getComputedStyle(article.querySelector("pre code"))
          .fontFamily,
        pageFamily: getComputedStyle(document.body).fontFamily,
      };
    } finally {
      sample.remove();
    }
  });
  assert.equal(typography.applied, true);
  assert.equal(typography.maxWidth, typography.expectedWidth);
  assert(typography.width < pane.width - 100);
  assert(typography.headingSize > typography.bodySize);
  assert.equal(typography.bodySize, 17);
  assert.equal(typography.fontLoaded, true);
  assert.match(typography.codeFamily, /monospace/);
  assert.doesNotMatch(typography.pageFamily, /Atkinson/);

  assert.equal(await preview.getByRole("table").count(), 1);
  assert.match(await preview.locator("pre > code").innerText(), /answer = 42/);
  assert.equal(await preview.locator("img, section").count(), 0);
  assert.equal(
    await preview.getByRole("link", { name: "Filtered URL" }).count(),
    0,
  );
  assert.equal(
    await preview
      .getByRole("link", { name: "Documentation" })
      .getAttribute("rel"),
    "noopener noreferrer",
  );
  const palettes = [
    ["Default", "default", "#934322", "#f1a77c"],
    ["Catppuccin", "catppuccin", "#7626c6", "#cba6f7"],
    ["Graphite", "graphite", "#365e61", "#a3c9cd"],
    ["Amber Minimal", "amber-minimal", "#974a08", "#fbbf24"],
  ];
  for (const [label, palette, light, dark] of palettes) {
    await page
      .getByRole("menubar")
      .getByRole("menuitem", { name: "Themes" })
      .click();
    const option = page.getByRole("menuitemradio", {
      name: label,
      exact: true,
    });
    await option.click();
    if (await option.isVisible()) await page.keyboard.press("Escape");
    await page.waitForFunction(
      (value) => document.documentElement.dataset.palette === value,
      palette,
    );
    for (const [mode, accent] of [
      ["light", light],
      ["dark", dark],
    ]) {
      await page.emulateMedia({ colorScheme: mode });
      await page.waitForFunction(
        (value) => document.documentElement.dataset.theme === value,
        mode,
      );
      const colors = await preview.evaluate((article, expected) => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 1;
        const context = canvas.getContext("2d");
        function rgb(color) {
          context.clearRect(0, 0, 1, 1);
          context.fillStyle = color;
          context.fillRect(0, 0, 1, 1);
          return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
        }
        function lightness(color) {
          return rgb(color)
            .map((channel) => channel / 255)
            .map((channel) =>
              channel <= 0.04045
                ? channel / 12.92
                : ((channel + 0.055) / 1.055) ** 2.4,
            )
            .reduce(
              (sum, value, index) =>
                sum + value * [0.2126, 0.7152, 0.0722][index],
              0,
            );
        }
        function contrast(foreground, background) {
          const a = lightness(foreground),
            b = lightness(background);
          return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        }
        const background =
          getComputedStyle(article).getPropertyValue("--background");
        const link = getComputedStyle(article.querySelector("a[href]"));
        const quote = getComputedStyle(article.querySelector("blockquote"));
        const code = getComputedStyle(article.querySelector("p code"));
        return {
          link: rgb(link.color),
          expected: rgb(expected),
          rule: rgb(quote.borderInlineStartColor),
          decoration: link.textDecorationLine,
          ratios: [
            contrast(link.color, background),
            contrast(quote.color, background),
            contrast(code.color, code.backgroundColor),
            contrast(
              getComputedStyle(article.querySelector("p")).color,
              background,
            ),
          ],
        };
      }, accent);
      assert.deepEqual(
        colors.link,
        colors.expected,
        label + " " + mode + " link",
      );
      assert.deepEqual(
        colors.rule,
        colors.expected,
        label + " " + mode + " quote rule",
      );
      assert.match(colors.decoration, /underline/);
      assert(
        colors.ratios.every((value) => value >= 4.5),
        label + " " + mode + ": " + colors.ratios,
      );
    }
  }
  assert.match(
    await (
      await page.request.get(
        origin + "/licenses/atkinson-hyperlegible-next.txt",
      )
    ).text(),
    /SIL Open Font License, Version 1.1/,
  );
  assert.deepEqual(unexpectedRequests, []);

  await tree.getByRole("button", { name: "Plain.txt", exact: true }).click();
  await editor.waitFor();
  assert.equal(await switcher.count(), 0);
  await tree.getByRole("button", { name: "Guide.MD", exact: true }).click();
  await preview.getByRole("heading", { name: "Unsaved guide" }).waitFor();
  await chooseMenu(page, "Edit", "Search File");
  const find = page.getByRole("region", { name: "Find in Guide.MD" });
  await find.waitFor();
  const draw = await find.boundingBox();
  const toggle = await controls.boundingBox();
  assert(draw.y >= toggle.y + toggle.height);

  await editor.waitFor();
  assert.equal(await switcher.getAttribute("aria-checked"), "false");
  assert.match(await editor.innerText(), /Unsaved guide/);
  console.log(
    "Markdown preview passed: live drafts, per-file switch, GFM table and code, source search, local Atkinson and license, all eight palette contrast checks, and no third-party requests.",
  );
} finally {
  await browser?.close();
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}
