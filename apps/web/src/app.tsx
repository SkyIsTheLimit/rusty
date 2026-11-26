import { RustyLogoButton } from "@/components/ui/rusty-logo-button";
import { Toaster } from "@/components/ui/sonner";
import { notifyError } from "@/lib/notify-error";
import { EditorLayout } from "./editor-layout";
import type { FileEntry, SearchHit, Workspace } from "@rusty/core";
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import type { EditorState } from "@codemirror/state";

import { EditorMenubar } from "@/components/ui/editor-menubar";
import { ThemePaletteMenu } from "@/components/ui/theme-palette-menu";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { useTheme } from "@/lib/use-theme";
import {
  dirty,
  EditorStatus,
  EditorTabs,
  type EditorJump,
  loadMarkdownPreview,
  loadTextEditor,
  MarkdownSwitch,
  useDocuments,
} from "@/features/editor";
import {
  FindPanel,
  MemorySettingsDialog,
  useSearchScheduler,
  WorkspaceSearchPane,
} from "@/features/search";
import {
  canPickFile,
  useFilePickers,
  UnsupportedBrowser,
  WorkspaceEmpty,
  WorkspaceExplorer,
  canOpenNativeFolder,
  useWorkspace,
} from "@/features/workspace";

const TextEditor = lazy(loadTextEditor);
const MarkdownPreview = lazy(loadMarkdownPreview);

export function App() {
  const { workspace, replace } = useWorkspace();
  const state = useDocuments(workspace);
  const editors = useRef(new Map<number, EditorState>());
  const editingArea = useRef<HTMLDivElement>(null);
  const { documents, active } = state;
  const {
    mode: themeMode,
    theme,
    toggleTheme,
    palette,
    setPalette,
  } = useTheme();
  const [mode, setMode] = useState<"files" | "content">();
  const [workspaceFocus, setWorkspaceFocus] = useState(0);
  const scheduler = useSearchScheduler();
  const [renderedIds, setRenderedIds] = useState<Set<number>>(() => new Set());
  const markdown = Boolean(active && /\.md$/i.test(active.entry.name));
  const rendered =
    markdown && active !== undefined && renderedIds.has(active.id);
  const [finds, setFinds] = useState<Record<number, number>>({});
  const [settings, setSettings] = useState(false);
  const [refreshRequest, setRefreshRequest] = useState(0);
  function renderMarkdown(id: number, next: boolean) {
    setRenderedIds((prior) => {
      if (prior.has(id) === next) return prior;
      const changed = new Set(prior);
      if (next) changed.add(id);
      else changed.delete(id);
      return changed;
    });
  }

  function closeFind(id: number) {
    setFinds((prior) => {
      if (!(id in prior)) return prior;
      const next = { ...prior };
      delete next[id];
      return next;
    });
  }

  function dismissFind(id: number) {
    closeFind(id);
    editingArea.current?.querySelector<HTMLElement>(".cm-content")?.focus();
  }

  function replaceWorkspace(next?: Workspace) {
    state.reset();
    setFinds({});
    setRenderedIds(new Set());
    setMode(undefined);
    setJump(undefined);
    replace(next);
  }

  function closeDocument(path: string) {
    const closing = documents.find((doc) => doc.entry.path === path);
    if (!state.close(path)) return false;
    if (closing) {
      closeFind(closing.id);
      renderMarkdown(closing.id, false);
    }
    setJump((pending) =>
      pending?.hit.entry.path === path ? undefined : pending,
    );
    return true;
  }

  function closeOtherDocuments(path: string) {
    if (!state.closeOthers(path)) return;
    for (const document of documents) {
      if (document.entry.path !== path) {
        closeFind(document.id);
        renderMarkdown(document.id, false);
      }
    }
    setJump((current) =>
      current?.hit.entry.path === path ? current : undefined,
    );
  }

  function showFind() {
    if (!active) return;
    renderMarkdown(active.id, false);
    setFinds((prior) => ({
      ...prior,
      [active.id]: (prior[active.id] ?? 0) + 1,
    }));
  }
  useEffect(() => {
    scheduler.setVisible(active?.entry.path ?? "");
  }, [scheduler, active?.entry.path]);
  const [jump, setJump] = useState<EditorJump>();
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const folderSupported = canOpenNativeFolder();
  const openSupported = canPickFile("open");
  const newSupported = canPickFile("new");

  useEffect(() => {
    const ids = new Set(documents.map(({ id }) => id));
    for (const id of editors.current.keys())
      if (!ids.has(id)) editors.current.delete(id);
  }, [documents]);

  function openSearch(next: "files" | "content") {
    setMode(next);
    setWorkspaceFocus((value) => value + 1);
  }
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        settings ||
        !(event.metaKey || event.ctrlKey) ||
        event.altKey ||
        event.key.toLowerCase() !== "f"
      )
        return;
      if (event.shiftKey && workspace) {
        event.preventDefault();
        event.stopPropagation();
        openSearch("content");
      } else if (!event.shiftKey && active) {
        event.preventDefault();
        event.stopPropagation();
        showFind();
      }
    }
    window.addEventListener("keydown", shortcut, true);
    return () => window.removeEventListener("keydown", shortcut, true);
  }, [active, settings, workspace]);

  function openDocument(entry: FileEntry) {
    setJump(undefined);
    return state.open(entry);
  }

  function selectDocument(path: string) {
    setJump(undefined);
    state.select(path);
  }

  function openHit(hit: SearchHit, focusEditor = true) {
    setJump(undefined);
    void state.open(hit.entry, () => {
      if (hit.from === undefined || hit.to === undefined) return;
      const document = documents.find(
        ({ entry }) => entry.path === hit.entry.path,
      );
      if (document) renderMarkdown(document.id, false);
      setJump({ hit, focusEditor });
    });
    if (mode === "files") setMode(undefined);
  }

  const { picking, choose, recent, close } = useFilePickers({
    workspace,
    opened: documents.map(({ entry }) => entry),
    selected: state.selected,
    restoreTabs: state.restoreTabs,
    open: openDocument,
    replace: replaceWorkspace,
    beginReplace: state.beginReplace,
    report: notifyError,
    refresh: () => setRefreshRequest((value) => value + 1),
  });

  if (!folderSupported && !openSupported) return <UnsupportedBrowser />;

  return (
    <main className="flex h-dvh min-h-0 flex-col overflow-hidden bg-background text-foreground">
      <EditorMenubar
        leading={<RustyLogoButton theme={theme} />}
        extraMenu={<ThemePaletteMenu value={palette} onChange={setPalette} />}
        trailing={<ThemeToggle mode={themeMode} toggle={toggleTheme} />}
        menus={[
          {
            label: "File",
            items: [
              {
                label: "New File",
                disabled: picking || !newSupported,
                select: () => void choose("new"),
              },
              null,
              {
                label: "Open File",
                disabled: picking || !openSupported,
                select: () => void choose("open"),
              },
              {
                label: "Open Folder",
                disabled: picking || !folderSupported,
                select: () => void choose("folder"),
              },
              {
                label: "Save",
                disabled:
                  !active ||
                  !dirty(active) ||
                  state.saving ||
                  active.separator === null,
                select: () => void state.save(),
              },
              null,
              {
                label: "Close Folder",
                disabled: picking || state.saving || !workspace,
                select: close,
              },
              null,
              { label: "Settings", select: () => setSettings(true) },
            ],
          },
          {
            label: "Edit",
            items: [
              {
                label: "Search File",
                shortcut: "⌘F",
                keys: "Meta+F Control+F",
                disabled: !active,
                select: showFind,
              },
              {
                label: "Search Workspace",
                shortcut: "⇧⌘F",
                keys: "Meta+Shift+F Control+Shift+F",
                disabled: !workspace,
                select: () => openSearch("content"),
              },
            ],
          },
        ]}
      />
      <MemorySettingsDialog
        open={settings}
        onOpenChange={setSettings}
        scheduler={scheduler}
      />
      <EditorLayout
        explorer={
          workspace && (
            <WorkspaceExplorer
              key={workspace.id}
              workspace={workspace}
              selected={state.selected}
              open={openDocument}
              findFile={() => openSearch("files")}
              refreshRequest={refreshRequest}
            />
          )
        }
        editor={
          <section
            className="flex min-h-0 min-w-0 flex-1 flex-col overflow-auto"
            aria-label="Editor"
          >
            <EditorTabs
              documents={documents}
              selected={state.selected}
              select={selectDocument}
              close={closeDocument}
              closeOthers={closeOtherDocuments}
              saving={state.saving}
            />
            <div
              ref={editingArea}
              className="relative flex min-h-0 min-w-0 flex-1 flex-col data-[markdown=true]:[--find-top:3rem]"
              data-markdown={markdown || undefined}
              onKeyDown={(event) => {
                if (event.key !== "Escape" || !active || !finds[active.id])
                  return;
                event.stopPropagation();
                dismissFind(active.id);
              }}
            >
              {documents
                .filter((d) => finds[d.id])
                .map((doc) => (
                  <FindPanel
                    key={doc.id}
                    mode="local"
                    workspace={workspace}
                    documents={documents}
                    scheduler={scheduler}
                    file={doc}
                    visible={active?.id === doc.id && !rendered}
                    focusRequest={finds[doc.id]}
                    close={() => dismissFind(doc.id)}
                    open={openHit}
                  />
                ))}
              {active ? (
                <>
                  {active.separator === null && (
                    <p className="border-b px-3 py-2 text-sm">
                      Mixed line endings. This file can be viewed but cannot be
                      saved in place.
                    </p>
                  )}
                  {markdown && (
                    <MarkdownSwitch
                      rendered={rendered}
                      setRendered={(next) => renderMarkdown(active.id, next)}
                    />
                  )}
                  {rendered ? (
                    <Suspense fallback={<p role="status">Loading preview…</p>}>
                      <MarkdownPreview source={active.draft.toString()} />
                    </Suspense>
                  ) : (
                    <Suspense fallback={<p role="status">Loading editor…</p>}>
                      <TextEditor
                        document={active}
                        dark={theme === "dark"}
                        palette={palette}
                        states={editors.current}
                        change={state.change}
                        save={() => void state.save()}
                        cursor={setCursor}
                        clearJump={() => setJump(undefined)}
                        jump={
                          jump?.hit.entry.path === active.entry.path
                            ? jump
                            : undefined
                        }
                      />
                    </Suspense>
                  )}
                </>
              ) : (
                <WorkspaceEmpty
                  folderSupported={folderSupported}
                  openSupported={openSupported}
                  workspaceOpen={Boolean(workspace)}
                  theme={theme}
                  picking={picking}
                  recent={recent}
                  choose={(mode) => void choose(mode)}
                />
              )}
            </div>
          </section>
        }
        search={
          mode &&
          workspace && (
            <WorkspaceSearchPane
              key={`${workspace.id}:${mode}`}
              workspace={workspace}
              documents={documents.filter(
                ({ entry }) => !entry.path.startsWith("/"),
              )}
              scheduler={scheduler}
              mode={mode}
              focusRequest={workspaceFocus}
              close={() => setMode(undefined)}
              open={openHit}
            />
          )
        }
      />
      <Toaster position="bottom-right" theme={theme} closeButton />
      <EditorStatus active={active} cursor={cursor} />
    </main>
  );
}
