import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { notifyError } from "@/lib/notify-error";

export function WorkspaceDropTarget({
  children,
  onItem,
  disabled,
}: {
  children: ReactNode;
  onItem: (item: DataTransferItem) => void;
  disabled: boolean;
}) {
  const depth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const isFiles = (event: DragEvent) =>
    event.dataTransfer.types.includes("Files");

  return (
    <section
      className="relative flex min-h-0 min-w-0 flex-1 flex-col"
      aria-label="Editor"
      onDragEnterCapture={(event) => {
        if (!isFiles(event)) return;
        event.preventDefault();
        depth.current++;
        setDragging(true);
      }}
      onDragOverCapture={(event) => {
        if (!isFiles(event)) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = disabled ? "none" : "copy";
      }}
      onDragLeaveCapture={() => {
        if (depth.current === 0) return;
        if (--depth.current === 0) setDragging(false);
      }}
      onDropCapture={(event) => {
        if (!isFiles(event)) return;
        event.preventDefault();
        event.stopPropagation();
        depth.current = 0;
        setDragging(false);
        if (disabled) return;
        const items = Array.from(event.dataTransfer.items).filter(
          (item) => item.kind === "file",
        );
        const [item] = items;
        if (!item || items.length !== 1) {
          notifyError(new Error("Drop one file or folder at a time."), "");
          return;
        }
        onItem(item);
      }}
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-auto">
        {children}
      </div>
      {dragging && !disabled && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2 z-30 grid place-items-center rounded-md border-2 border-dashed border-primary bg-background/90 text-sm font-medium"
        >
          Drop a file or folder to open
        </div>
      )}
    </section>
  );
}
