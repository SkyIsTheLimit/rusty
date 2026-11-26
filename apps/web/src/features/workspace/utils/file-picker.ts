import type { FileEntry, Workspace } from "@rusty/core";

type PickerMode = "open" | "new";
type PickerWindow = Window & {
  showOpenFilePicker?: (options: {
    startIn?: FileSystemHandle;
    multiple: false;
  }) => Promise<FileSystemFileHandle[]>;
  showSaveFilePicker?: (options: {
    startIn?: FileSystemDirectoryHandle;
    suggestedName: string;
  }) => Promise<FileSystemFileHandle>;
};

export function canPickFile(mode: PickerMode) {
  const picker = window as PickerWindow;
  return (
    typeof (mode === "open"
      ? picker.showOpenFilePicker
      : picker.showSaveFilePicker) === "function"
  );
}

export async function pickFile(
  mode: PickerMode,
  workspace: Workspace | undefined,
  opened: FileEntry[],
  previousFile?: FileSystemFileHandle,
): Promise<FileEntry | undefined> {
  const picker = window as PickerWindow;
  const startIn = workspace?.root;
  const handle =
    mode === "open"
      ? (
          await picker.showOpenFilePicker?.({
            startIn: previousFile ?? startIn,
            multiple: false,
          })
        )?.[0]
      : await picker.showSaveFilePicker?.({
          startIn,
          suggestedName: "Untitled.txt",
        });
  if (!handle) return;
  return fileEntryForHandle(handle, workspace, opened);
}

export async function fileEntryForHandle(
  handle: FileSystemFileHandle,
  workspace: Workspace | undefined,
  opened: FileEntry[],
): Promise<FileEntry> {
  const relative = await workspace?.root.resolve(handle);
  if (relative?.length) {
    return {
      kind: "file",
      path: relative.join("/"),
      name: handle.name,
      handle,
    };
  }
  const standalone = opened.filter(({ path }) => path.startsWith("/"));
  for (const entry of standalone) {
    if (await entry.handle.isSameEntry(handle)) return entry;
  }
  // Workspace paths are relative, so standalone files have their own keys.
  const prefix = "/" + handle.name;
  let path = prefix;
  for (
    let index = 2;
    standalone.some((entry) => entry.path === path);
    index++
  ) {
    path = prefix + " [" + index + "]";
  }
  return { kind: "file", path, name: handle.name, handle };
}
