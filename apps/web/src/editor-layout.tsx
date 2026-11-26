import { useSyncExternalStore, type ReactNode } from "react";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";

const desktop = "(min-width: 48rem)";
function subscribe(callback: () => void) {
  const media = window.matchMedia(desktop);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

export function EditorLayout({
  explorer,
  editor,
  search,
}: {
  explorer?: ReactNode;
  editor: ReactNode;
  search?: ReactNode;
}) {
  const resizable = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(desktop).matches,
    () => false,
  );
  const content = (
    <div
      className={
        search
          ? "grid h-full min-h-0 min-w-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(9rem,35%)] md:grid-cols-[minmax(0,1fr)_18rem] md:grid-rows-1"
          : "flex h-full min-h-0 min-w-0 flex-1 flex-col"
      }
    >
      {editor}
      {search}
    </div>
  );

  if (explorer && resizable) {
    return (
      <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
        <ResizablePanel
          id="explorer"
          defaultSize="12rem"
          minSize="9rem"
          maxSize="45%"
          groupResizeBehavior="preserve-pixel-size"
        >
          {explorer}
        </ResizablePanel>
        <ResizableHandle aria-label="Resize Explorer" />
        <ResizablePanel id="editor" minSize="55%">
          {content}
        </ResizablePanel>
      </ResizablePanelGroup>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {explorer}
      {content}
    </div>
  );
}
