import { useEffect, useState } from "react";
import type { FileEntry, SearchHit, Workspace } from "@rusty/core";
import { notifyError } from "@/lib/notify-error";
import {
  useDocuments,
  useDocumentStorage,
  useEditorPresentation,
  useUnsavedWarning,
  useWordWrap,
} from "@/features/editor";
import { useSearchScheduler } from "@/features/search";
import {
  canOpenNativeFolder,
  canPickFile,
  useFilePickers,
  useRespectGitignore,
  useWorkspace,
} from "@/features/workspace";

export function useRustySession() {
  const { workspace, replace } = useWorkspace();
  const storage = useDocumentStorage(workspace);
  const tabs = useDocuments(storage, {
    confirmDiscard: (message) => window.confirm(message),
    reportError: notifyError,
  });
  useUnsavedWarning(tabs.hasDirty);
  const presentation = useEditorPresentation(tabs.active);
  const { wordWrap, setWordWrap } = useWordWrap();
  const scheduler = useSearchScheduler();
  const [workspaceSearchOpen, setWorkspaceSearchOpen] = useState(false);
  const [workspaceFocus, setWorkspaceFocus] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [refreshRequest, setRefreshRequest] = useState(0);
  const { respectGitignore, setRespectGitignore } = useRespectGitignore();
  const refresh = () => setRefreshRequest((value) => value + 1);
  const capabilities = {
    folder: canOpenNativeFolder(),
    open: canPickFile("open"),
    create: canPickFile("new"),
  };

  useEffect(() => {
    scheduler.setVisible(tabs.active?.entry.path ?? "");
  }, [scheduler, tabs.active?.entry.path]);

  function replaceWorkspace(next?: Workspace) {
    tabs.reset();
    presentation.reset();
    setWorkspaceSearchOpen(false);
    replace(next);
  }

  const files = useFilePickers({
    workspace,
    opened: tabs.documents.map(({ entry }) => entry),
    selected: tabs.selected,
    restoreTabs: tabs.restoreTabs,
    open: openDocument,
    replace: replaceWorkspace,
    beginReplace: tabs.beginReplace,
    report: notifyError,
    refresh,
  });

  async function openDocument(entry: FileEntry, onSelected?: () => void) {
    presentation.clearJump();
    const opened = await tabs.open(entry, onSelected);
    if (opened) files.remember(entry.handle);
    return opened;
  }

  function selectDocument(path: string) {
    presentation.clearJump();
    tabs.select(path);
  }

  function closeDocument(path: string) {
    const closing = tabs.documents.find(({ entry }) => entry.path === path);
    if (tabs.close(path)) presentation.closeDocument(closing, path);
  }

  function closeOtherDocuments(path: string) {
    if (tabs.closeOthers(path))
      presentation.closeOtherDocuments(tabs.documents, path);
  }

  function openHit(hit: SearchHit, focusEditor = true) {
    void openDocument(hit.entry, () => {
      const document = tabs.documents.find(
        ({ entry }) => entry.path === hit.entry.path,
      );
      presentation.jumpTo(hit, focusEditor, document);
    });
  }

  function openWorkspaceSearch() {
    setWorkspaceSearchOpen(true);
    setWorkspaceFocus((value) => value + 1);
  }

  return {
    workspace,
    tabs,
    files,
    capabilities,
    presentation,
    scheduler,
    wordWrap,
    setWordWrap,
    settingsOpen,
    setSettingsOpen,
    refreshRequest,
    refresh,
    respectGitignore,
    setRespectGitignore,
    workspaceSearchOpen,
    workspaceFocus,
    openWorkspaceSearch,
    closeWorkspaceSearch: () => setWorkspaceSearchOpen(false),
    openDocument,
    selectDocument,
    closeDocument,
    closeOtherDocuments,
    openHit,
  };
}

export type RustySession = ReturnType<typeof useRustySession>;
