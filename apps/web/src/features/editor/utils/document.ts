import { Text } from "@codemirror/state";
import type {
  FileEntry,
  EditorFileAccess,
  DiskStamp,
  SearchHit,
} from "@rusty/core";
export type EditorDocument = {
  id: number;
  revision: number;
  savedRevision: number;
  entry: FileEntry;
  snapshot: Blob;
  stamp: DiskStamp;
  checkpoint: Text;
  draft: Text;
  separator: string | null;
  bom: boolean;
};
let nextId = 0;
export async function readDocument(
  access: EditorFileAccess,
  entry: FileEntry,
): Promise<EditorDocument> {
  const { lines, ...file } = await access.open(entry);
  const draft = Text.of(lines);
  return {
    ...file,
    id: ++nextId,
    revision: 0,
    savedRevision: 0,
    entry,
    draft,
    checkpoint: draft,
  };
}
export function dirty(doc: EditorDocument) {
  return !doc.draft.eq(doc.checkpoint);
}

export type EditorJump = { hit: SearchHit; focusEditor: boolean };
