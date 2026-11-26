import type {
  EditorResult,
  EditorResults,
  EditorWorkerReply,
  EditorWorkerRequest,
} from "./editor-protocol";
import type { EditorCommand, FolderEntry, FileEntry } from "./files";
export type Workspace = Awaited<ReturnType<typeof openWorkspace>>;
export function createEditorFileAccess() {
  const worker = new Worker(new URL("./editor.worker.ts", import.meta.url), {
    type: "module",
    name: "rusty-editor",
  });
  const pending = new Map<
    number,
    { resolve: (value: EditorResult) => void; reject: (error: Error) => void }
  >();
  let next = 0;

  let closed: Error | undefined;
  function dispose(reason = new Error("Workspace closed.")) {
    closed = reason;
    worker.terminate();
    for (const waiter of pending.values()) waiter.reject(reason);
    pending.clear();
  }
  worker.onerror = (e) =>
    dispose(new Error(e.message || "Editor worker failed."));
  worker.addEventListener("messageerror", () =>
    dispose(new Error("Could not read the editor worker reply.")),
  );
  worker.onmessage = ({ data }: MessageEvent<EditorWorkerReply>) => {
    const waiter = pending.get(data.id);
    pending.delete(data.id);
    if (data.kind === "error") waiter?.reject(new Error(data.message));
    else waiter?.resolve(data.value);
  };
  function call<C extends EditorCommand>(
    command: C,
  ): Promise<EditorResults[C["kind"]]> {
    if (closed) return Promise.reject(closed);
    return new Promise((resolve, reject) => {
      const id = ++next;
      pending.set(id, {
        resolve: (value) => resolve(value as EditorResults[C["kind"]]),
        reject,
      });
      try {
        worker.postMessage({ id, command } satisfies EditorWorkerRequest);
      } catch (error) {
        pending.delete(id);
        reject(error);
      }
    });
  }
  return {
    dispose,
    list: (entry: FolderEntry) =>
      call({ kind: "list", handle: entry.handle, path: entry.path }),
    open: (entry: FileEntry) => call({ kind: "open", handle: entry.handle }),
    save: (command: Omit<Extract<EditorCommand, { kind: "save" }>, "kind">) =>
      call({ ...command, kind: "save" }),
  };
}

export type EditorFileAccess = ReturnType<typeof createEditorFileAccess>;

export async function openWorkspace(root: FileSystemDirectoryHandle) {
  const access = createEditorFileAccess();
  try {
    const entries = await access.list({
      kind: "directory",
      name: root.name,
      handle: root,
      path: "",
    });
    return { ...access, name: root.name, root, entries };
  } catch (error) {
    access.dispose();
    throw error;
  }
}
