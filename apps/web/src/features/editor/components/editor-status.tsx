import type { EditorDocument } from "@/features/editor/utils/document";
import { dirty } from "@/features/editor/utils/document";

export function EditorStatus({
  active,
  cursor,
}: {
  active?: EditorDocument;
  cursor: { line: number; column: number };
}) {
  const extension = active?.entry.name.match(/^[^.].*\.([a-z\d]+)$/i)?.[1];
  return (
    <footer className="flex shrink-0 justify-between border-t px-3 py-1 text-xs text-muted-foreground">
      <span aria-live="polite">
        {active && dirty(active) ? "Unsaved changes" : ""}
      </span>
      {active && (
        <span>
          Ln {cursor.line}, Col {cursor.column}{" "}
          <span>UTF-8{active.bom && " BOM"}</span>{" "}
          <span>{extension?.toUpperCase() ?? "Plain text"}</span>
        </span>
      )}
    </footer>
  );
}
