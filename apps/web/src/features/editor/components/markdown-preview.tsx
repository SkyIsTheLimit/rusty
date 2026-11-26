import "@fontsource-variable/atkinson-hyperlegible-next";
import "@fontsource-variable/atkinson-hyperlegible-next/wght-italic.css";
import "./markdown-preview.css";

import Markdown from "react-markdown";
import { MarkdownLink } from "./markdown-link";
import remarkGfm from "remark-gfm";

const plugins = [remarkGfm];
const components = { a: MarkdownLink };

function previewUrl(url: string, key: string) {
  if (key !== "href") return undefined;
  if (url.startsWith("#") || /^https?:\/\//i.test(url)) return url;
  return undefined;
}

export function MarkdownPreview({ source }: { source: string }) {
  return (
    <div className="min-h-0 min-w-0 flex-1 overflow-auto p-6 pt-12">
      <article
        aria-label="Rendered Markdown"
        className="markdown-preview prose mx-auto w-full max-w-prose"
      >
        <Markdown
          skipHtml
          disallowedElements={["img"]}
          remarkPlugins={plugins}
          components={components}
          urlTransform={previewUrl}
        >
          {source}
        </Markdown>
      </article>
    </div>
  );
}
