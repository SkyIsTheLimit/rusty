import type { Text } from "@codemirror/state";
import type { EditorFileAccess, FileEntry } from "@rusty/core";
import { useRef, useState } from "react";
import { dirty, type EditorDocument } from "../utils/document";
import type { DocumentStorage } from "./use-document-storage";

export function useDocuments(
  storage: DocumentStorage,
  {
    confirmDiscard,
    reportError,
  }: {
    confirmDiscard: (message: string) => boolean;
    reportError: (error: unknown, fallback: string) => void;
  },
) {
  const [documents, setDocuments] = useState<EditorDocument[]>([]);
  const [selected, setSelected] = useState("");
  const [saving, setSaving] = useState(false);
  const generation = useRef(0);
  const editVersion = useRef(0);
  const selection = useRef(0);
  const busy = useRef(false);
  const active = documents.find(({ entry }) => entry.path === selected);
  const hasDirty = documents.some(dirty);

  function beginReplace(action = "open another folder") {
    if (
      busy.current ||
      (hasDirty && !confirmDiscard(`Discard unsaved changes and ${action}?`))
    )
      return;

    const workspaceVersion = generation.current;
    const approvedEdits = editVersion.current;
    // Permission to discard only covers edits present when the picker opens.
    return () =>
      !busy.current &&
      workspaceVersion === generation.current &&
      approvedEdits === editVersion.current;
  }

  function reset() {
    storage.reset();
    generation.current++;
    selection.current++;
    setDocuments([]);
    setSelected("");
  }

  async function open(entry: FileEntry, onSelected?: () => void) {
    const requested = ++selection.current;
    const version = generation.current;
    if (documents.some((document) => document.entry.path === entry.path)) {
      setSelected(entry.path);
      onSelected?.();
      return true;
    }
    try {
      const opened = await storage.open(entry);
      if (generation.current !== version) return false;
      setDocuments((prior) =>
        prior.some((item) => item.entry.path === entry.path)
          ? prior
          : [...prior, opened],
      );
      if (requested === selection.current) {
        setSelected(entry.path);
        onSelected?.();
      }
      return true;
    } catch (error) {
      if (version === generation.current && requested === selection.current) {
        reportError(error, "Could not open the file.");
      }
      return false;
    }
  }

  function restoreTabs(
    entries: FileEntry[],
    preferred: string,
    target: EditorFileAccess | undefined,
    isCurrent: () => boolean,
    beforeApply: () => void,
  ) {
    return storage.restore(entries, target, isCurrent, (restored) => {
      beforeApply();
      setDocuments(restored);
      setSelected(
        restored.find(({ entry }) => entry.path === preferred)?.entry.path ??
          restored[0]?.entry.path ??
          "",
      );
    });
  }

  function change(path: string, draft: Text) {
    editVersion.current++;
    setDocuments((prior) =>
      prior.map((item) =>
        item.entry.path === path
          ? { ...item, draft, revision: item.revision + 1 }
          : item,
      ),
    );
  }

  function select(path: string) {
    selection.current++;
    setSelected(path);
  }

  function close(path: string) {
    if (busy.current) return false;
    const index = documents.findIndex((item) => item.entry.path === path);
    if (index < 0) return false;
    const document = documents[index];
    if (
      dirty(document) &&
      !confirmDiscard(`Discard unsaved changes to ${document.entry.name}?`)
    )
      return false;
    selection.current++;
    const remaining = documents.filter((item) => item.entry.path !== path);
    setDocuments(remaining);
    if (selected === path)
      setSelected(
        remaining[Math.min(index, remaining.length - 1)]?.entry.path ?? "",
      );
    return true;
  }

  function closeOthers(path: string) {
    if (busy.current || documents.length < 2) return false;
    const keep = documents.find((item) => item.entry.path === path);
    if (!keep) return false;

    const dirtyOthers = documents.filter(
      (item) => item !== keep && dirty(item),
    );
    if (dirtyOthers.length) {
      const targets =
        dirtyOthers.length === 1
          ? dirtyOthers[0].entry.name
          : `${dirtyOthers.length} other files`;
      if (!confirmDiscard(`Discard unsaved changes to ${targets}?`))
        return false;
    }

    selection.current++;
    setDocuments([keep]);
    setSelected(path);
    return true;
  }

  async function save() {
    if (!active || busy.current) return;
    if (!dirty(active)) return;
    if (active.separator === null) {
      reportError(
        new Error(
          "This file has mixed line endings and cannot be saved in place.",
        ),
        "",
      );
      return;
    }

    busy.current = true;
    setSaving(true);

    try {
      const snapshot = await storage.save(active, active.separator);
      if (!snapshot) return;
      setDocuments((prior) =>
        prior.map((item) =>
          item.entry === active.entry
            ? {
                ...item,
                snapshot,
                checkpoint: active.draft,
                savedRevision: active.revision,
              }
            : item,
        ),
      );
    } catch (error) {
      reportError(error, "Could not save. Your edits are still open.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return {
    documents,
    hasDirty,
    selected,
    active,
    saving,
    beginReplace,
    restoreTabs,
    reset,
    open,
    change,
    select,
    close,
    closeOthers,
    save,
  };
}
