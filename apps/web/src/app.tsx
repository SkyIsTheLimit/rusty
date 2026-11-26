import { Toaster } from "@/components/ui/sonner";
import { EditorHistoryProvider, EditorStatus } from "@/features/editor";
import { MemorySettingsDialog, WorkspaceSearchPane } from "@/features/search";
import {
  FolderEmptyState,
  StartScreen,
  UnsupportedBrowser,
  WorkspaceExplorer,
} from "@/features/workspace";
import { useTheme } from "@/lib/use-theme";
import { EditorLayout } from "./editor-layout";
import { RustyEditorPane } from "./rusty-editor-pane";
import { RustyMenubar } from "./rusty-menubar";
import { useRustySession } from "./use-rusty-session";
import { useRustyShortcuts } from "./use-rusty-shortcuts";

export function App() {
  const session = useRustySession();
  const theme = useTheme();
  const { tabs, files, workspace, presentation, scheduler, capabilities } =
    session;
  const macShortcuts = navigator.platform.startsWith("Mac");

  useRustyShortcuts({
    mac: macShortcuts,
    settingsOpen: session.settingsOpen,
    findFile: tabs.active ? presentation.showFind : undefined,
    searchWorkspace: workspace ? session.openWorkspaceSearch : undefined,
    toggleWordWrap: () => session.setWordWrap((current) => !current),
  });

  if (!capabilities.folder && !capabilities.open) {
    return <UnsupportedBrowser theme={theme.theme} />;
  }

  const emptyProps = {
    theme: theme.theme,
    openSupported: capabilities.open,
    picking: files.picking,
    respectGitignore: session.respectGitignore,
    refreshRequest: session.refreshRequest,
    recent: files.recent,
    clearRecent: files.clearRecent,
    choose: files.choose,
  };

  return (
    <main className="flex h-dvh min-h-0 flex-col overflow-hidden bg-background text-foreground">
      <RustyMenubar
        macShortcuts={macShortcuts}
        theme={theme}
        session={session}
      />
      <MemorySettingsDialog
        open={session.settingsOpen}
        onOpenChange={session.setSettingsOpen}
        scheduler={scheduler}
      />
      <EditorHistoryProvider documents={tabs.documents}>
        <EditorLayout
          explorer={
            workspace && (
              <WorkspaceExplorer
                key={workspace.id}
                workspace={workspace}
                selected={tabs.selected}
                open={session.openDocument}
                scheduler={scheduler}
                refreshRequest={session.refreshRequest}
                refresh={session.refresh}
                respectGitignore={session.respectGitignore}
                setRespectGitignore={session.setRespectGitignore}
              />
            )
          }
          editor={
            <RustyEditorPane
              theme={theme}
              session={session}
              empty={
                workspace ? (
                  <FolderEmptyState root={workspace.root} {...emptyProps} />
                ) : (
                  <StartScreen
                    folderSupported={capabilities.folder}
                    {...emptyProps}
                  />
                )
              }
            />
          }
          search={
            session.workspaceSearchOpen &&
            workspace && (
              <WorkspaceSearchPane
                key={workspace.id}
                workspace={workspace}
                documents={tabs.documents.filter(
                  ({ entry }) => !entry.path.startsWith("/"),
                )}
                scheduler={scheduler}
                focusRequest={session.workspaceFocus}
                close={session.closeWorkspaceSearch}
                open={session.openHit}
              />
            )
          }
        />
      </EditorHistoryProvider>
      <Toaster position="bottom-right" theme={theme.theme} closeButton />
      <EditorStatus active={tabs.active} cursor={presentation.cursor} />
    </main>
  );
}
