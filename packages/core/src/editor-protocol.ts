import type { EditorCommand, OpenedFile, WorkspaceEntry } from "./files";

export type EditorResults = {
  list: WorkspaceEntry[];
  open: OpenedFile;
  save: Blob;
};

export type EditorResult = EditorResults[EditorCommand["kind"]];

export type EditorWorkerRequest = {
  id: number;
  command: EditorCommand;
};

export type EditorWorkerReply =
  | { id: number; kind: "result"; value: EditorResult }
  | { id: number; kind: "error"; message: string };
