import { notifyError } from "@/lib/notify-error";
import { requestWrite } from "@/lib/file-permissions";
import type { Text } from "@codemirror/state";
import { useEffect, useRef, useState } from "react";

import {
  dirty,
  readDocument,
  type EditorDocument,
} from "@/features/editor/utils/document";
import {
  createEditorFileAccess,
  type EditorFileAccess,
  type FileEntry,
  type Workspace,
} from "@rusty/core";

export function useDocuments(workspace?: Workspace) {
  const [documents, setDocuments] = useState<EditorDocument[]>([]);
  const [selected, setSelected] = useState("");
  const [saving, setSaving] = useState(false);
  const generation = useRef(0);
  const editVersion = useRef(0);
  const selection = useRef(0);
  const busy = useRef(false);
  const standalone = useRef<EditorFileAccess>(null);
  useEffect(
    () => () => {
      standalone.current?.dispose();
      standalone.current = null;
    },
    [],
  );

  const active = documents.find(({ entry }) => entry.path === selected);
  const hasDirty = documents.some(dirty);

  useEffect(() => {
    if (!hasDirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasDirty]);

  function beginReplace(action = "open another folder") {
    if (
      busy.current ||
      (hasDirty && !window.confirm(`Discard unsaved changes and ${action}?`))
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
    standalone.current?.dispose();
    standalone.current = null;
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
      const access =
        workspace ?? (standalone.current ??= createEditorFileAccess());
      const opened = await readDocument(access, entry);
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
        notifyError(error, "Could not open the file.");
      }
      return false;
    }
  }

  async function restoreTabs(
    entries: FileEntry[],
    preferred: string,
    target: Workspace | undefined,
    isCurrent: () => boolean,
    beforeApply: () => void,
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
      beforeApply();
      if (!target && access) standalone.current = access;
      setDocuments(restored);
      setSelected(
        restored.find(({ entry }) => entry.path === preferred)?.entry.path ??
          restored[0]?.entry.path ??
          "",
      );
      return true;
    } finally {
      if (!target && access && standalone.current !== access) access.dispose();
    }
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
      !window.confirm(`Discard unsaved changes to ${document.entry.name}?`)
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
      if (!window.confirm(`Discard unsaved changes to ${targets}?`))
        return false;
    }

    selection.current++;
    setDocuments([keep]);
    setSelected(path);
    return true;
  }

  async function save() {
    const access = workspace ?? standalone.current;
    if (!access || !active || busy.current) return;
    if (!dirty(active)) return;
    if (active.separator === null) {
      notifyError(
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
      await requestWrite(active.entry.handle);
      const snapshot = await access.save({
        handle: active.entry.handle,
        text: active.draft.toString(),
        snapshot: active.snapshot,
        separator: active.separator,
        bom: active.bom,
      });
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
      notifyError(error, "Could not save. Your edits are still open.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return {
    workspace,
    documents,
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
