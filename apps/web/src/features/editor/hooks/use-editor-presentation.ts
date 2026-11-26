import { useState } from "react";
import type { SearchHit } from "@rusty/core";
import type { EditorDocument, EditorJump } from "../utils/document";

export function useEditorPresentation(active?: EditorDocument) {
  const [renderedIds, setRenderedIds] = useState<Set<number>>(() => new Set());
  const [finds, setFinds] = useState<Record<number, number>>({});
  const [jump, setJump] = useState<EditorJump>();
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const markdown = Boolean(active && /\.md$/i.test(active.entry.name));
  const rendered =
    markdown && active !== undefined && renderedIds.has(active.id);

  function renderMarkdown(id: number, next: boolean) {
    setRenderedIds((prior) => {
      if (prior.has(id) === next) return prior;
      const changed = new Set(prior);
      if (next) changed.add(id);
      else changed.delete(id);
      return changed;
    });
  }

  function closeFind(id: number) {
    setFinds((prior) => {
      if (!(id in prior)) return prior;
      const next = { ...prior };
      delete next[id];
      return next;
    });
  }

  function showFind() {
    if (!active) return;
    renderMarkdown(active.id, false);
    setFinds((prior) => ({
      ...prior,
      [active.id]: (prior[active.id] ?? 0) + 1,
    }));
  }

  function reset() {
    setFinds({});
    setRenderedIds(new Set());
    clearJump();
  }

  function remove(document: EditorDocument | undefined) {
    if (!document) return;
    closeFind(document.id);
    renderMarkdown(document.id, false);
  }

  function clearJump() {
    setJump(undefined);
  }

  function closeDocument(closing: EditorDocument | undefined, path: string) {
    remove(closing);
    setJump((pending) =>
      pending?.hit.entry.path === path ? undefined : pending,
    );
  }

  function closeOtherDocuments(documents: EditorDocument[], keepPath: string) {
    for (const document of documents) {
      if (document.entry.path !== keepPath) remove(document);
    }
    setJump((pending) =>
      pending?.hit.entry.path === keepPath ? pending : undefined,
    );
  }

  return {
    finds,
    closeFind,
    showFind,
    markdown,
    rendered,
    renderMarkdown,
    cursor,
    setCursor,
    jump,
    clearJump,
    reset,
    closeDocument,
    closeOtherDocuments,
    jumpTo: (
      hit: SearchHit,
      focusEditor: boolean,
      document?: EditorDocument,
    ) => {
      if (hit.from === undefined || hit.to === undefined) return;
      if (document) renderMarkdown(document.id, false);
      setJump({ hit, focusEditor });
    },
  };
}
