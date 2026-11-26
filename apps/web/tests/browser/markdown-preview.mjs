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
  const typography = await preview.evaluate((article) => {
    const sample = document.createElement("div");
    sample.className = "max-w-prose";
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
      };
    } finally {
      sample.remove();
    }
  });
  assert.equal(typography.applied, true);
  assert.equal(typography.maxWidth, typography.expectedWidth);
  assert(typography.width < pane.width - 100);
  assert(typography.headingSize > typography.bodySize);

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
    "Markdown preview passed: live drafts, per-file switch, GFM table and code, source search, and no remote image requests.",
  );
} finally {
  await browser?.close();
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}
