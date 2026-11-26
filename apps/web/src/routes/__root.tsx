import { HeadContent, Scripts, createRootRoute } from "@tanstack/react-router";

import style from "../style.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "UTF-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1.0" },
      { title: "Rusty | A Rust based file editor" },
    ],
    links: [
      { rel: "stylesheet", href: style },
      { rel: "icon", type: "image/svg+xml", href: "/app-logo.svg" },
      {
        rel: "apple-touch-icon",
        sizes: "180x180",
        href: "/apple-touch-icon.png",
      },
    ],
  }),
  shellComponent: RootDocument,
});

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
