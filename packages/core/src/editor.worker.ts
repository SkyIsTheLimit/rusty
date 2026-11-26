import { writeVerifiedSnapshot } from "./verified-save";
import init, {
  directory_order,
  open_text,
  encode_save,
} from "./generated/file_search.js";
import type {
  EditorResult,
  EditorWorkerReply,
  EditorWorkerRequest,
} from "./editor-protocol";
import {
  children,
  errorMessage,
  MAX_EDIT_BYTES,
  stampOf,
  type EditorCommand,
  type WorkspaceEntry,
} from "./files";
const worker = self as DedicatedWorkerGlobalScope;
let ready: ReturnType<typeof init> | undefined;

function initialize() {
  return (ready ??= init().catch((error: unknown) => {
    ready = undefined;
    throw error;
  }));
}

async function execute(command: EditorCommand): Promise<EditorResult> {
  await initialize();
  if (command.kind === "list") {
    const entries: WorkspaceEntry[] = [];
    for await (const entry of children(command.handle, command.path))
      entries.push(entry);
    const order = directory_order(
      entries.map((e) => (e.kind === "directory" ? "0" : "1") + e.name),
    );
    return Array.from(order, (i) => entries[i]);
  }
  if (command.kind === "open") {
    const file = await command.handle.getFile();
    if (file.size > MAX_EDIT_BYTES)
      throw new Error(
        "This editor opens files up to 8 MiB. Search the workspace to search larger files.",
      );
    const buffer = await file.arrayBuffer();
    const doc = open_text(new Uint8Array(buffer));
    try {
      return {
        lines: doc.take_lines(),
        separator: doc.ending || null,
        bom: doc.bom,
        snapshot: new Blob([buffer]),
        stamp: stampOf(file),
      };
    } finally {
      doc.free();
    }
  }
  const bytes = encode_save(command.text, command.separator, command.bom);
  if (bytes.length > MAX_EDIT_BYTES)
    throw new Error("The edited file exceeds the 8 MiB editing limit.");
  const snapshot = new Blob([bytes as Uint8Array<ArrayBuffer>]);
  await writeVerifiedSnapshot(command.handle, command.snapshot, snapshot);
  return snapshot;
}
function reply(message: EditorWorkerReply) {
  worker.postMessage(message);
}

worker.addEventListener(
  "message",
  async ({ data }: MessageEvent<EditorWorkerRequest>) => {
    const { id, command } = data;
    try {
      reply({ id, kind: "result", value: await execute(command) });
    } catch (error) {
      reply({
        id,
        kind: "error",
        message: errorMessage(error, "File operation failed."),
      });
    }
  },
);
