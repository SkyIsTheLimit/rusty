import { notifyError } from "@/lib/notify-error";
import { useEffect, useState } from "react";
import {
  emptySearch,
  type Workspace,
  type SearchScheduler,
  type SearchState,
  type SearchMode,
} from "@rusty/core";
import type { EditorDocument } from "@/features/editor";
export type SearchProps = {
  workspace?: Workspace;
  scheduler: SearchScheduler;
  documents: EditorDocument[];
  mode: SearchMode;
  file?: EditorDocument;
};
export function useSearchSession({
  workspace,
  scheduler,
  documents,
  mode,
  file,
}: SearchProps) {
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [cancelled, setCancelled] = useState(false);
  const [result, setResult] = useState<{ key: string; state: SearchState }>();
  const versions =
    mode === "local"
      ? file?.id + "." + file?.revision
      : mode === "files"
        ? documents.map((d) => d.id).join(",")
        : documents.map((d) => d.id + "." + d.revision).join(",");
  const key = JSON.stringify([mode, versions, query, attempt]);
  const entry = file?.entry,
    revision = file?.revision,
    documentId = file?.id;
  useEffect(() => {
    if (!query || cancelled || (mode !== "local" && !workspace)) return;
    // Pin this worker to the same document revisions as its result key.
    const drafts = new Map(
      (mode === "local" && file ? [file] : documents).map((doc) => [
        doc.entry.path,
        doc,
      ]),
    );
    let stop: (() => void) | undefined;
    const timer = setTimeout(() => {
      stop = scheduler.start(
        mode === "local" ? "file:" + documentId : "workspace",
        {
          mode,
          query,
          root: workspace?.root,
          file: entry,
          draftLength: file?.draft.length,
          revision,
          documentId,
          openEntries: entry
            ? undefined
            : [...drafts.values()].map((doc) => doc.entry),
        },
        (path, offset, limit) => {
          const doc = drafts.get(path);
          if (!doc) return null;
          let end = Math.min(doc.draft.length, offset + limit);
          // Keep surrogate pairs intact when sending a UTF-16 chunk to Wasm.
          if (
            limit > 0 &&
            end < doc.draft.length &&
            /[\uD800-\uDBFF]/.test(doc.draft.sliceString(end - 1, end))
          )
            end++;
          return {
            text: doc.draft.sliceString(offset, end),
            revision: doc.revision,
            documentId: doc.id,
            done: end === doc.draft.length,
          };
        },
        (state) => {
          if (state.phase === "error")
            notifyError(new Error(state.error), "Search failed.");
          setResult({ key, state });
        },
      );
    }, 100);
    return () => {
      clearTimeout(timer);
      stop?.();
    };
  }, [
    scheduler,
    workspace,
    mode,
    query,
    key,
    entry,
    revision,
    documentId,
    cancelled,
  ]);
  const state = !cancelled && result?.key === key ? result.state : emptySearch;
  return {
    query,
    state,
    cancelled,
    change: (value: string) => {
      setCancelled(false);
      setQuery(value);
    },
    cancel: () => setCancelled(true),
    retry: () => {
      setCancelled(false);
      setAttempt((i) => i + 1);
    },
  };
}
