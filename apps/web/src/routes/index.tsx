import { ClientOnly, createFileRoute } from "@tanstack/react-router";

import { App } from "../app";

export const Route = createFileRoute("/")({ component: EditorRoute });

function EditorRoute() {
  return (
    <ClientOnly
      fallback={
        <main className="p-4" aria-busy="true">
          <p className="text-sm">Opening Rusty…</p>
        </main>
      }
    >
      <App />
    </ClientOnly>
  );
}
