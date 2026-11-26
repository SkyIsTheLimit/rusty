export type FileEntry = {
  kind: "file";
  path: string;
  name: string;
  handle: FileSystemFileHandle;
};
export type FolderEntry = {
  kind: "directory";
  path: string;
  name: string;
  handle: FileSystemDirectoryHandle;
};
export type WorkspaceEntry = FileEntry | FolderEntry;
export type DiskStamp = { size: number; modified: number };
export type OpenedFile = {
  lines: string[];
  separator: string | null;
  bom: boolean;
  snapshot: Blob;
  stamp: DiskStamp;
};
export type EditorCommand =
  | { kind: "list"; handle: FileSystemDirectoryHandle; path: string }
  | { kind: "open"; handle: FileSystemFileHandle }
  | {
      kind: "save";
      handle: FileSystemFileHandle;
      text: string;
      separator: string;
      bom: boolean;
      snapshot: Blob;
    };
export const MAX_EDIT_BYTES = 8 * 1024 * 1024;
export function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}
export async function* children(
  handle: FileSystemDirectoryHandle,
  prefix: string,
): AsyncGenerator<WorkspaceEntry> {
  const dir = handle as FileSystemDirectoryHandle & {
    values(): AsyncIterable<FileSystemDirectoryHandle | FileSystemFileHandle>;
  };
  for await (const item of dir.values()) {
    const path = prefix ? prefix + "/" + item.name : item.name;
    yield item.kind === "file"
      ? { kind: "file", name: item.name, path, handle: item }
      : { kind: "directory", name: item.name, path, handle: item };
  }
}
export function stampOf(file: File): DiskStamp {
  return { size: file.size, modified: file.lastModified };
}
