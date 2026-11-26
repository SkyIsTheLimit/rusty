import type { EditorDocument } from "../utils/document";
import { FileTab } from "./file-tab";

export function EditorTabs({
  documents,
  selected,
  select,
  close,
  closeOthers,
  saving,
}: {
  documents: EditorDocument[];
  selected: string;
  select: (path: string) => void;
  close: (path: string) => void;
  closeOthers: (path: string) => void;
  saving: boolean;
}) {
  return (
    <nav
      aria-label="Open files"
      className="flex shrink-0 overflow-x-auto border-b"
    >
      {documents.map((document) => {
        const { path } = document.entry;
        return (
          <FileTab
            key={path}
            document={document}
            active={path === selected}
            select={() => select(path)}
            close={() => close(path)}
            closeOthers={() => closeOthers(path)}
            canCloseOthers={documents.length > 1}
            saving={saving}
          />
        );
      })}
    </nav>
  );
}
