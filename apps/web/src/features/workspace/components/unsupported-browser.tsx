import { MonitorX } from "lucide-react";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

import { RustyWordmark } from "./rusty-wordmark";

export function UnsupportedBrowser({ theme }: { theme: "light" | "dark" }) {
  return (
    <main className="flex min-h-dvh bg-background text-foreground">
      <Empty>
        <EmptyHeader>
          <RustyWordmark theme={theme} />
          <EmptyMedia variant="icon">
            <MonitorX aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle role="heading" aria-level={1} className="text-base">
            This browser isn’t supported
          </EmptyTitle>
          <EmptyDescription>
            Try desktop Chrome or Microsoft Edge to open local files and
            folders.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </main>
  );
}
