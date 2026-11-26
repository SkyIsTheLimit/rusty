import { useRef, useState } from "react";
import { openWorkspace, type FileEntry, type Workspace } from "@rusty/core";
import { fileEntryForHandle, pickFile } from "../utils/file-picker";
import { openNativeFolder } from "../utils/folder";
import { resolveTabs } from "../utils/tab-session";
import { handlePermission, type RecentEntry } from "../utils/recent-workspace";
import { useRecentWorkspace } from "./use-recent-workspace";
import { droppedHandle } from "../utils/dropped-handle";
import type { ErrorAction } from "@/lib/notify-error";
import { useWorkspaceSession, type RestoreTabs } from "./use-workspace-session";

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
  restoreTabs: RestoreTabs;
  open: (entry: FileEntry) => Promise<boolean>;
  replace: (workspace?: Workspace) => void;
  beginReplace: (action?: string) => (() => boolean) | undefined;
  report: (error: unknown, fallback: string, action?: ErrorAction) => void;
  refresh: () => void;
}) {
  const chooseLatest = useRef(choose);
  chooseLatest.current = choose;
  const pending = useRef(false);
  const [picking, setPicking] = useState(false);
  const { recent, load, remember, forget, clear, closeFolder, writeTabs } =
    useRecentWorkspace();
  const replacementGuard = useRef(beginReplace);
  replacementGuard.current = beginReplace;
  const interaction = useRef(0);
  useWorkspaceSession({
    workspace,
    opened,
    selected,
    replace,
    restoreTabs,
    interaction,
    load,
    writeTabs,
  });

  async function adoptFolder(
    next: Workspace,
    canReplace: () => boolean,
    recoverTabs: boolean,
  ) {
    let adopted = false;
    try {
      // A dropped folder is a fresh workspace; picker selections may restore tabs.
      const history = recoverTabs ? await load() : undefined;
      const savedRoot = history?.entries.find(
        ({ id }) => id === history.activeFolder,
      )?.handle;
      const savedTabs =
        savedRoot?.kind === "directory" &&
        !workspace &&
        (await savedRoot.isSameEntry(next.root).catch(() => false))
          ? history?.tabs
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
  }

  async function openFile(
    entry: FileEntry | undefined,
    source: "recent" | "new" | "open",
  ) {
    if (!entry) return;
    // Detect missing recent files before the editor handles the error.
    if (source === "recent") await entry.handle.getFile();
    if (!(await open(entry))) return;
    if (source === "new" && !entry.path.startsWith("/")) refresh();
  }

  async function choose(
    choice:
      | "folder"
      | "open"
      | "new"
      | RecentEntry
      | { drop: DataTransferItem }
      | { reselect: FileSystemFileHandle },
  ): Promise<void> {
    if (pending.current) return;
    const drop =
      typeof choice === "object" && "drop" in choice ? choice.drop : undefined;
    const reselect =
      typeof choice === "object" && "reselect" in choice
        ? choice.reselect
        : undefined;
    const previous =
      typeof choice === "object" && "handle" in choice ? choice : undefined;
    const previousFile =
      previous?.handle.kind === "file" ? previous.handle : undefined;
    function offerFilePicker(message: string) {
      if (!previousFile) return;
      report(new Error(message), "", {
        label: "Select File",
        onClick: () => void chooseLatest.current({ reselect: previousFile }),
      });
    }
    let isFolder = choice === "folder" || previous?.handle.kind === "directory";
    let canReplace = isFolder ? beginReplace() : undefined;
    if (isFolder && !canReplace) return;
    interaction.current++;
    pending.current = true;
    setPicking(true);
    try {
      const handle = drop ? await droppedHandle(drop) : previous?.handle;
      if (drop && handle?.kind === "directory") {
        isFolder = true;
        canReplace = replacementGuard.current();
        if (!canReplace) return;
      }
      if (previous) {
        // Request within the user gesture, without waiting on IndexedDB.
        const permission = handlePermission(
          previous.handle,
          "requestPermission",
        );
        if (permission && (await permission) !== "granted") {
          if (previousFile) {
            offerFilePicker(
              `Rusty no longer has access to ${previousFile.name}. Select it again to reopen it.`,
            );
            return;
          }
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
          handle?.kind === "directory"
            ? await openWorkspace(handle)
            : await openNativeFolder();
        await adoptFolder(next, canReplace, !drop);
      } else if (handle?.kind === "file") {
        await openFile(
          await fileEntryForHandle(handle, workspace, opened),
          previous ? "recent" : "open",
        );
      } else if (choice === "new" || choice === "open" || reselect) {
        const picker = choice === "new" ? "new" : "open";
        await openFile(
          await pickFile(picker, workspace, opened, reselect),
          picker,
        );
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      if (
        previous &&
        error instanceof DOMException &&
        error.name === "NotFoundError"
      ) {
        forget(previous.id);
        if (previousFile) {
          offerFilePicker(
            `${previousFile.name} is no longer in its previous location.`,
          );
          return;
        }
        report(
          new Error(
            "This item is no longer available. Open it again from its new location.",
          ),
          "",
        );
        return;
      }
      if (
        previousFile &&
        error instanceof DOMException &&
        ["NotAllowedError", "SecurityError"].includes(error.name)
      ) {
        offerFilePicker(
          `Rusty no longer has access to ${previousFile.name}. Select it again to reopen it.`,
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

  function clearRecent(kind: FileSystemHandleKind, ids?: string[]) {
    if (kind === "directory" && !workspace) interaction.current++;
    clear(kind, ids);
  }

  return {
    picking,
    choose,
    recent: recent.entries,
    close,
    remember,
    clearRecent,
  };
}
