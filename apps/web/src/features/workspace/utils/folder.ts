import { openWorkspace } from "@rusty/core";
type PickerWindow = Window & {
  showDirectoryPicker?: (options: {
    mode: "readwrite";
  }) => Promise<FileSystemDirectoryHandle>;
};
export function canOpenNativeFolder() {
  return typeof (window as PickerWindow).showDirectoryPicker === "function";
}
export async function openNativeFolder() {
  const pick = (window as PickerWindow).showDirectoryPicker;
  if (!pick) throw new Error("Writable folder access is unavailable.");
  return openWorkspace(await pick.call(window, { mode: "readwrite" }));
}
