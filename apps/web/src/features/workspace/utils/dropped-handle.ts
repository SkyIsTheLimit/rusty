type NativeHandle = FileSystemDirectoryHandle | FileSystemFileHandle;

export async function droppedHandle(item: DataTransferItem) {
  const nativeItem = item as DataTransferItem & {
    getAsFileSystemHandle?: () => Promise<NativeHandle | null>;
  };
  // The browser only exposes the native handle during the drop event itself.
  const handle = await nativeItem.getAsFileSystemHandle?.();
  if (!handle) {
    throw new Error(
      "Could not access the dropped item. Use Open File or Open Folder instead.",
    );
  }
  return handle;
}
