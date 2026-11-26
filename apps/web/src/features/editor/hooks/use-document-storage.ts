import { useEffect, useRef } from "react";
import {
  createEditorFileAccess,
  type EditorFileAccess,
  type FileEntry,
} from "@rusty/core";
import { requestWrite } from "@/lib/file-permissions";
import { readDocument, type EditorDocument } from "../utils/document";

export type DocumentStorage = {
  open: (entry: FileEntry) => Promise<EditorDocument>;
  restore: (
    entries: FileEntry[],
    target: EditorFileAccess | undefined,
    isCurrent: () => boolean,
    apply: (restored: EditorDocument[]) => void,
  ) => Promise<boolean>;
  save: (
    document: EditorDocument,
    separator: string,
  ) => Promise<Blob> | undefined;
  reset: () => void;
};

export function useDocumentStorage(
  workspace?: EditorFileAccess,
): DocumentStorage {
  const standalone = useRef<EditorFileAccess>(null);

  function reset() {
    standalone.current?.dispose();
    standalone.current = null;
  }

  useEffect(() => reset, []);

  async function restore(
    entries: FileEntry[],
    target: EditorFileAccess | undefined,
    isCurrent: () => boolean,
    apply: (restored: EditorDocument[]) => void,
  ) {
    if (!isCurrent()) return false;
    const access =
      target ?? (entries.length ? createEditorFileAccess() : undefined);
    const restored: EditorDocument[] = [];
    try {
      for (const entry of entries) {
        if (!isCurrent() || !access) break;
        const document = await readDocument(access, entry).catch(
          () => undefined,
        );
        if (document) restored.push(document);
      }
      if (!isCurrent()) return false;
      if (!target && restored.length === 0) return true;
      apply(restored);
      if (!target && access) standalone.current = access;
      return true;
    } finally {
      if (!target && access && standalone.current !== access) access.dispose();
    }
  }

  function save(document: EditorDocument, separator: string) {
    const access = workspace ?? standalone.current;
    if (!access) return;
    return requestWrite(document.entry.handle).then(() =>
      access.save({
        handle: document.entry.handle,
        text: document.draft.toString(),
        snapshot: document.snapshot,
        separator,
        bom: document.bom,
      }),
    );
  }

  return {
    open: (entry) =>
      readDocument(
        workspace ?? (standalone.current ??= createEditorFileAccess()),
        entry,
      ),
    restore,
    save,
    reset,
  };
}
