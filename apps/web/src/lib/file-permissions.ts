export async function requestWrite(handle: FileSystemFileHandle) {
  const writable = handle as FileSystemFileHandle & {
    requestPermission?: (options: {
      mode: "readwrite";
    }) => Promise<PermissionState>;
  };
  if (
    writable.requestPermission &&
    (await writable.requestPermission({ mode: "readwrite" })) !== "granted"
  )
    throw new Error(
      "Write permission was denied. Your changes are still open.",
    );
}
