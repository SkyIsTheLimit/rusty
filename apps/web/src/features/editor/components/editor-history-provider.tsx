import { createContext, useEffect, useRef, type ReactNode } from "react";
import type { EditorState } from "@codemirror/state";
import type { EditorDocument } from "../utils/document";

type EditorHistory = {
  read: (id: number) => EditorState | undefined;
  write: (id: number, state: EditorState) => void;
};

export const EditorHistoryContext = createContext<EditorHistory | null>(null);

export function EditorHistoryProvider({
  documents,
  children,
}: {
  documents: EditorDocument[];
  children: ReactNode;
}) {
  const states = useRef(new Map<number, EditorState>());
  const history = useRef<EditorHistory>({
    read: (id) => states.current.get(id),
    write: (id, state) => states.current.set(id, state),
  });
  useEffect(() => {
    const ids = new Set(documents.map(({ id }) => id));
    for (const id of states.current.keys()) {
      if (!ids.has(id)) states.current.delete(id);
    }
  }, [documents]);
  return (
    <EditorHistoryContext value={history.current}>
      {children}
    </EditorHistoryContext>
  );
}
