import { EditorMenubar } from "@/components/ui/editor-menubar";
import { RustyLogoButton } from "@/components/ui/rusty-logo-button";
import { ThemePaletteMenu } from "@/components/ui/theme-palette-menu";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { dirty } from "@/features/editor";
import type { useTheme } from "@/lib/use-theme";
import type { RustySession } from "./use-rusty-session";

export function RustyMenubar({
  macShortcuts,
  theme,
  session,
}: {
  macShortcuts: boolean;
  theme: Pick<
    ReturnType<typeof useTheme>,
    "theme" | "palette" | "setPalette" | "mode" | "toggleTheme"
  >;
  session: Pick<
    RustySession,
    | "files"
    | "tabs"
    | "workspace"
    | "capabilities"
    | "presentation"
    | "wordWrap"
    | "setWordWrap"
    | "setSettingsOpen"
    | "openWorkspaceSearch"
  >;
}) {
  const {
    files,
    tabs,
    workspace,
    capabilities,
    presentation,
    wordWrap,
    setWordWrap,
  } = session;
  const { picking, choose, recent } = files;
  const { active, saving } = tabs;
  const recentGroups = [
    { label: "Folders", kind: "directory", supported: capabilities.folder },
    { label: "Files", kind: "file", supported: capabilities.open },
  ].flatMap(({ label, kind, supported }) => {
    const items = recent
      .filter(({ handle }) => handle.kind === kind)
      .map((entry) => ({
        id: entry.id,
        label: entry.handle.name || (kind === "directory" ? "Folder" : "File"),
        select: () => void choose(entry),
        disabled: !supported,
      }));
    return items.length ? [{ label, items }] : [];
  });
  return (
    <EditorMenubar
      leading={<RustyLogoButton theme={theme.theme} />}
      extraMenu={
        <ThemePaletteMenu value={theme.palette} onChange={theme.setPalette} />
      }
      trailing={<ThemeToggle mode={theme.mode} toggle={theme.toggleTheme} />}
      menus={[
        {
          label: "File",
          items: [
            {
              label: "New File",
              disabled: picking || !capabilities.create,
              select: () => void choose("new"),
            },
            null,
            {
              label: "Open File",
              disabled: picking || !capabilities.open,
              select: () => void choose("open"),
            },
            {
              label: "Open Folder",
              disabled: picking || !capabilities.folder,
              select: () => void choose("folder"),
            },
            {
              label: "Open Recent",
              groups: recentGroups,
              emptyLabel: "No recent folders or files",
              disabled: picking,
            },
            {
              label: "Save",
              disabled:
                !active ||
                !dirty(active) ||
                saving ||
                active.separator === null,
              select: () => void tabs.save(),
            },
            null,
            {
              label: "Close Folder",
              disabled: picking || saving || !workspace,
              select: files.close,
            },
            null,
            { label: "Settings", select: () => session.setSettingsOpen(true) },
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
              select: presentation.showFind,
            },
            {
              label: "Search Workspace",
              shortcut: "⇧⌘F",
              keys: "Meta+Shift+F Control+Shift+F",
              disabled: !workspace,
              select: session.openWorkspaceSearch,
            },
            null,
            {
              label: "Word Wrap",
              checked: wordWrap,
              setChecked: setWordWrap,
              shortcut: macShortcuts ? "⌥Z" : undefined,
              keys: macShortcuts ? "Alt+Z" : undefined,
            },
          ],
        },
      ]}
    />
  );
}
