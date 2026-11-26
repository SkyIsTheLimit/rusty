import type { FileEntry, Workspace } from "@rusty/core";
import {
  handlePermission,
  type SavedTab,
  type SavedTabs,
} from "./recent-workspace";

export function tabSnapshot(opened: FileEntry[], selected: string): SavedTabs {
  return {
    selected,
    entries: opened.map(({ path, handle }) =>
      path.startsWith("/") ? { path, handle } : { path },
    ),
  };
}

async function resolveTab(
  tab: SavedTab,
  workspace?: Workspace,
): Promise<FileEntry | undefined> {
  if (tab.handle) {
    if ((await handlePermission(tab.handle, "queryPermission")) !== "granted")
      return;
    return {
      kind: "file",
      path: tab.path,
      name: tab.handle.name,
      handle: tab.handle,
    };
  }
  if (!workspace) return;
  const segments = tab.path.split("/");
  if (
    segments.some((segment) => !segment || segment === "." || segment === "..")
  )
    return;
  const name = segments.pop();
  if (!name) return;
  let directory = workspace.root;
  for (const segment of segments)
    directory = await directory.getDirectoryHandle(segment);
  const handle = await directory.getFileHandle(name);
  return { kind: "file", path: tab.path, name, handle };
}

export async function resolveTabs(
  tabs: SavedTabs | undefined,
  workspace: Workspace | undefined,
  isCurrent: () => boolean,
) {
  const entries: FileEntry[] = [];
  for (const tab of tabs?.entries ?? []) {
    if (!isCurrent()) break;
    const entry = await resolveTab(tab, workspace).catch(() => undefined);
    if (entry) entries.push(entry);
  }
  return entries;
}
