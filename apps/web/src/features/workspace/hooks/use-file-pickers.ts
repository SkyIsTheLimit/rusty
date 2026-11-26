import { useEffect, useRef, useState } from "react";
import { openWorkspace, type FileEntry, type Workspace } from "@rusty/core";
import { fileEntryForHandle, pickFile } from "../utils/file-picker";
import { canOpenNativeFolder, openNativeFolder } from "../utils/folder";
import { resolveTabs, tabSnapshot } from "../utils/tab-session";
import { handlePermission, type RecentEntry } from "../utils/recent-workspace";
import { useRecentWorkspace } from "./use-recent-workspace";

export function useFilePickers({
  workspace,
  opened,
  selected,
  restoreTabs,
  open,
  replace,
  beginReplace,
  report,
  refresh,
}: {
  workspace?: Workspace;
  opened: FileEntry[];
  selected: string;
  restoreTabs: (
    entries: FileEntry[],
    preferred: string,
    target: Workspace | undefined,
    isCurrent: () => boolean,
    beforeApply: () => void,
  ) => Promise<boolean>;
  open: (entry: FileEntry) => Promise<boolean>;
  replace: (workspace?: Workspace) => void;
  beginReplace: (action?: string) => (() => boolean) | undefined;
  report: (error: unknown, fallback: string) => void;
  refresh: () => void;
}) {
  const pending = useRef(false);
  const [picking, setPicking] = useState(false);
  const { recent, load, remember, forget, closeFolder, writeTabs } =
    useRecentWorkspace();
  const latest = useRef({ workspace, opened, replace, load, restoreTabs });
  latest.current = { workspace, opened, replace, load, restoreTabs };
  const interaction = useRef(0);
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

  async function choose(choice: "folder" | "open" | "new" | RecentEntry) {
    if (pending.current) return;
    const previous = typeof choice === "string" ? undefined : choice;
    const isFolder =
      choice === "folder" || previous?.handle.kind === "directory";
    const canReplace = isFolder ? beginReplace() : undefined;
    if (isFolder && !canReplace) return;
    interaction.current++;
    pending.current = true;
    setPicking(true);
    try {
      if (previous) {
        // Request within the user gesture, without waiting on IndexedDB.
        const permission = handlePermission(
          previous.handle,
          "requestPermission",
        );
        if (permission && (await permission) !== "granted") {
          report(
            new Error(
              "Access was not granted. Try again or choose another item.",
            ),
            "",
          );
          return;
        }
      }
      if (canReplace) {
        const next =
          previous?.handle.kind === "directory"
            ? await openWorkspace(previous.handle)
            : await openNativeFolder();
        let adopted = false;
        try {
          // Regranting access to the same saved folder can restore its tabs.
          const history = await load();
          const savedRoot = history.entries.find(
            ({ id }) => id === history.activeFolder,
          )?.handle;
          const savedTabs =
            savedRoot?.kind === "directory" &&
            !workspace &&
            (await savedRoot.isSameEntry(next.root).catch(() => false))
              ? history.tabs
              : undefined;
          const entries = await resolveTabs(savedTabs, next, canReplace);
          const applied = await restoreTabs(
            entries,
            savedTabs?.selected ?? "",
            next,
            canReplace,
            () => {
              replace(next);
              adopted = true;
            },
          );
          if (applied) remember(next.root, savedTabs);
          else
            report(
              new Error(
                "The current workspace changed while opening another folder. It is still open.",
              ),
              "",
            );
        } finally {
          if (!adopted) next.dispose();
        }
      } else {
        const entry =
          previous?.handle.kind === "file"
            ? await fileEntryForHandle(previous.handle, workspace, opened)
            : choice === "open" || choice === "new"
              ? await pickFile(choice, workspace, opened)
              : undefined;
        if (!entry) return;
        // An unavailable remembered file can be removed without reopening the picker.
        if (previous) await entry.handle.getFile();
        if (!(await open(entry))) return;
        if (entry.path.startsWith("/")) remember(entry.handle);
        else if (choice === "new") refresh();
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      if (
        previous &&
        error instanceof DOMException &&
        error.name === "NotFoundError"
      ) {
        forget(previous.id);
        report(
          new Error(
            "This item is no longer available. Open it again from its new location.",
          ),
          "",
        );
        return;
      }
      report(
        error,
        isFolder ? "Could not open the folder." : "Could not open the file.",
      );
    } finally {
      pending.current = false;
      setPicking(false);
    }
  }

  function close() {
    if (pending.current || !workspace || !beginReplace("close this folder")?.())
      return;
    interaction.current++;
    closeFolder();
    replace();
  }

  return { picking, choose, recent: recent.entries, close };
}
