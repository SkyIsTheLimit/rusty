import { useEffect, useRef, type RefObject } from "react";
import { openWorkspace, type FileEntry, type Workspace } from "@rusty/core";
import { canOpenNativeFolder } from "../utils/folder";
import {
  handlePermission,
  type RecentWorkspace,
  type SavedTabs,
} from "../utils/recent-workspace";
import { resolveTabs, tabSnapshot } from "../utils/tab-session";

export type RestoreTabs = (
  entries: FileEntry[],
  preferred: string,
  target: Workspace | undefined,
  isCurrent: () => boolean,
  beforeApply: () => void,
) => Promise<boolean>;

export function useWorkspaceSession({
  workspace,
  opened,
  selected,
  replace,
  restoreTabs,
  interaction,
  load,
  writeTabs,
}: {
  workspace?: Workspace;
  opened: FileEntry[];
  selected: string;
  replace: (workspace?: Workspace) => void;
  restoreTabs: RestoreTabs;
  interaction: RefObject<number>;
  load: () => Promise<RecentWorkspace>;
  writeTabs: (tabs: SavedTabs, workspaceOpen: boolean) => void;
}) {
  const latest = useRef({ workspace, opened, replace, load, restoreTabs });
  latest.current = { workspace, opened, replace, load, restoreTabs };
  const saved = useRef<
    { workspace?: Workspace; opened: FileEntry[]; selected: string } | undefined
  >(undefined);

  useEffect(() => {
    const previous = saved.current;
    if (!previous && !workspace && opened.length === 0) return;
    if (
      previous?.workspace === workspace &&
      previous?.selected === selected &&
      previous.opened.length === opened.length &&
      previous.opened.every((entry, index) => entry === opened[index])
    )
      return;
    saved.current = { workspace, opened, selected };
    writeTabs(tabSnapshot(opened, selected), Boolean(workspace));
  }, [workspace, opened, selected, writeTabs]);

  useEffect(() => {
    let cancelled = false;
    const canRestore = () =>
      !cancelled &&
      interaction.current === 0 &&
      !latest.current.workspace &&
      latest.current.opened.length === 0;

    async function restore() {
      const history = await latest.current.load();
      const handle = history.entries.find(
        ({ id }) => id === history.activeFolder,
      )?.handle;
      if (!canRestore()) return;
      let next: Workspace | undefined;
      let adopted = false;
      try {
        if (
          handle?.kind === "directory" &&
          canOpenNativeFolder() &&
          (await handlePermission(handle, "queryPermission")?.catch(
            () => undefined,
          )) === "granted" &&
          canRestore()
        )
          next = await openWorkspace(handle).catch(() => undefined);

        const entries = await resolveTabs(history.tabs, next, canRestore);
        await latest.current.restoreTabs(
          entries,
          history.tabs?.selected ?? "",
          next,
          canRestore,
          () => {
            latest.current.replace(next);
            adopted = true;
          },
        );
      } finally {
        if (!adopted) next?.dispose();
      }
    }

    // A stale handle or unavailable storage must not prevent opening fresh items.
    void restore().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
}
