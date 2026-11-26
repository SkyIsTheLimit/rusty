const store = "workspace";
const key = "recent";
const legacyKey = "last-folder";

export type RecentEntry = {
  id: string;
  handle: FileSystemDirectoryHandle | FileSystemFileHandle;
};
export type SavedTab = { path: string; handle?: FileSystemFileHandle };
export type SavedTabs = { entries: SavedTab[]; selected: string };
export type RecentWorkspace = {
  entries: RecentEntry[];
  activeFolder?: string;
  tabs?: SavedTabs;
};

async function access<T>(
  mode: IDBTransactionMode,
  request: (entries: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("rusty", 1);
    open.onupgradeneeded = () => open.result.createObjectStore(store);
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(store, mode);
      const result = request(transaction.objectStore(store));
      transaction.oncomplete = () => resolve(result.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export async function readRecent(): Promise<RecentWorkspace> {
  const recent = await access("readonly", (entries) => entries.get(key));
  if (recent) return recent;
  const legacy = await access("readonly", (entries) => entries.get(legacyKey));
  if (legacy?.kind !== "directory") return { entries: [] };
  return {
    entries: [{ id: "last-folder", handle: legacy }],
    activeFolder: "last-folder",
  };
}

export function saveRecent(recent: RecentWorkspace) {
  return access("readwrite", (entries) => {
    entries.delete(legacyKey);
    return entries.put(recent, key);
  });
}

type HandlePermission = {
  queryPermission?: (options: {
    mode: "read" | "readwrite";
  }) => Promise<PermissionState>;
  requestPermission?: (options: {
    mode: "read" | "readwrite";
  }) => Promise<PermissionState>;
};

export function handlePermission(
  handle: RecentEntry["handle"],
  method: keyof HandlePermission,
) {
  return (handle as HandlePermission)[method]?.({
    mode: handle.kind === "directory" ? "readwrite" : "read",
  });
}
