import { notifyError } from "@/lib/notify-error";
import { useEffect, useState } from "react";
import {
  emptySearch,
  type Workspace,
  type SearchScheduler,
  type SearchState,
} from "@rusty/core";
import type { EditorDocument } from "@/features/editor";
export type LocalSearch = {
  mode: "local";
  scheduler: SearchScheduler;
  file: EditorDocument;
};

export type WorkspaceSearch = {
  mode: "content";
  scheduler: SearchScheduler;
  workspace: Workspace;
  documents: EditorDocument[];
};

export function useSearchSession(target: LocalSearch | WorkspaceSearch) {
  const { mode, scheduler } = target;
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [cancelled, setCancelled] = useState(false);
  const [result, setResult] = useState<{ key: string; state: SearchState }>();
  const versions =
    mode === "local"
      ? target.file.id + "." + target.file.revision
      : target.documents.map((d) => d.id + "." + d.revision).join(",");
  const key = JSON.stringify([mode, versions, query, attempt]);
  const entry = mode === "local" ? target.file.entry : undefined;
  const root = mode === "content" ? target.workspace.root : undefined;
  useEffect(() => {
    if (!query || cancelled) return;
    // Pin this worker to the same document revisions as its result key.
    const draftDocuments =
      target.mode === "local" ? [target.file] : target.documents;
    const drafts = new Map(draftDocuments.map((doc) => [doc.entry.path, doc]));
    const source =
      target.mode === "local"
        ? {
            mode: target.mode,
            file: target.file.entry,
            draftLength: target.file.draft.length,
            revision: target.file.revision,
            documentId: target.file.id,
          }
        : {
            mode: target.mode,
            root: target.workspace.root,
            openEntries: draftDocuments.map((doc) => doc.entry),
          };
    const session =
      target.mode === "local" ? "file:" + target.file.id : "workspace";
    let stop: (() => void) | undefined;
    const timer = setTimeout(() => {
      stop = scheduler.start(
        session,
        { ...source, query },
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
    // key reflects the identity and revision of every draft in the source.
  }, [scheduler, query, key, entry, root, cancelled]);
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

export type SearchSession = ReturnType<typeof useSearchSession>;
