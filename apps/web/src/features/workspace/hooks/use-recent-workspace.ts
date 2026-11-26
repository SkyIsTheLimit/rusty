import { useRef, useState } from "react";
import {
  readRecent,
  saveRecent,
  type RecentEntry,
  type RecentWorkspace,
  type SavedTabs,
} from "../utils/recent-workspace";

const empty: RecentWorkspace = { entries: [] };
const limit = 8;

export function useRecentWorkspace() {
  const [recent, setRecent] = useState(empty);
  const queue = useRef<Promise<RecentWorkspace> | undefined>(undefined);

  function load() {
    return (queue.current ??= readRecent()
      .catch(() => empty)
      .then((value) => {
        setRecent(value);
        return value;
      }));
  }

  function update(
    change: (
      prior: RecentWorkspace,
    ) => Promise<RecentWorkspace> | RecentWorkspace,
  ) {
    queue.current = load().then(async (prior) => {
      const next = await change(prior);
      // Reflect the completed write so an immediate reload keeps the change.
      await saveRecent(next).catch(() => undefined);
      setRecent(next);
      return next;
    });
  }

  function remember(handle: RecentEntry["handle"], tabs?: SavedTabs) {
    update(async (prior) => {
      let match: RecentEntry | undefined;
      for (const entry of prior.entries) {
        if (
          entry.handle.kind !== handle.kind ||
          entry.handle.name !== handle.name
        )
          continue;
        if (await entry.handle.isSameEntry(handle).catch(() => false)) {
          match = entry;
          break;
        }
      }
      const id = match?.id ?? crypto.randomUUID();
      const entries = [
        { id, handle },
        ...prior.entries.filter((entry) => entry.id !== id),
      ];
      const activeFolder =
        handle.kind === "directory" ? id : prior.activeFolder;
      const trimmed = entries.slice(0, limit);
      const activeEntry = entries.find((entry) => entry.id === activeFolder);
      if (activeEntry && !trimmed.includes(activeEntry))
        trimmed[limit - 1] = activeEntry;
      return {
        entries: trimmed,
        activeFolder,
        tabs: handle.kind === "directory" ? tabs : prior.tabs,
      };
    });
  }

  function forget(id: string) {
    update((prior) => ({
      ...prior,
      entries: prior.entries.filter((entry) => entry.id !== id),
      activeFolder: prior.activeFolder === id ? undefined : prior.activeFolder,
    }));
  }

  function clear(kind: FileSystemHandleKind, ids?: string[]) {
    const scoped = ids && new Set(ids);
    update((prior) => ({
      ...prior,
      entries: prior.entries.filter(
        ({ id, handle }) => handle.kind !== kind || (scoped && !scoped.has(id)),
      ),
      activeFolder: kind === "directory" ? undefined : prior.activeFolder,
    }));
  }

  function closeFolder() {
    update((prior) => ({ entries: prior.entries }));
  }

  function writeTabs(tabs: SavedTabs, workspaceOpen: boolean) {
    update((prior) => {
      if (workspaceOpen || !prior.activeFolder || !prior.tabs)
        return { ...prior, tabs };
      // A folder may still need permission. Keep its tab slots while updating the standalone ones.
      const remaining = [...tabs.entries];
      const entries = prior.tabs.entries
        .flatMap((tab) => (tab.handle ? remaining.splice(0, 1) : [tab]))
        .concat(remaining);
      const selected = entries.some(
        ({ path }) => path === prior.tabs?.selected && !path.startsWith("/"),
      )
        ? prior.tabs.selected
        : tabs.selected;
      return { ...prior, tabs: { entries, selected } };
    });
  }

  return { recent, load, remember, forget, clear, closeFolder, writeTabs };
}
