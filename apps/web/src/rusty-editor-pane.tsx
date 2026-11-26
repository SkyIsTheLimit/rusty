import { useRef, type ReactNode } from "react";
import { EditorDocumentView, EditorTabs } from "@/features/editor";
import { FindPanel } from "@/features/search";
import { WorkspaceDropTarget } from "@/features/workspace";
import type { useTheme } from "@/lib/use-theme";
import type { RustySession } from "./use-rusty-session";

export function RustyEditorPane({
  theme,
  session,
  empty,
}: {
  theme: Pick<ReturnType<typeof useTheme>, "theme" | "palette">;
  session: Pick<
    RustySession,
    | "tabs"
    | "files"
    | "settingsOpen"
    | "presentation"
    | "scheduler"
    | "wordWrap"
    | "selectDocument"
    | "closeDocument"
    | "closeOtherDocuments"
    | "openHit"
  >;
  empty: ReactNode;
}) {
  const { tabs, files, settingsOpen, presentation, scheduler, wordWrap } =
    session;
  const { active, documents } = tabs;
  const { markdown, rendered, finds, jump } = presentation;
  const editingArea = useRef<HTMLDivElement>(null);

  function dismissFind(id: number) {
    presentation.closeFind(id);
    editingArea.current?.querySelector<HTMLElement>(".cm-content")?.focus();
  }

  return (
    <WorkspaceDropTarget
      disabled={files.picking || settingsOpen}
      onItem={(drop) => void files.choose({ drop })}
    >
      <EditorTabs
        documents={documents}
        selected={tabs.selected}
        select={session.selectDocument}
        close={session.closeDocument}
        closeOthers={session.closeOtherDocuments}
        saving={tabs.saving}
      />
      <div
        ref={editingArea}
        className="relative flex min-h-0 min-w-0 flex-1 flex-col data-[markdown=true]:[--find-top:3rem]"
        data-markdown={markdown || undefined}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !active || !finds[active.id]) return;
          event.stopPropagation();
          dismissFind(active.id);
        }}
      >
        {documents
          .filter(({ id }) => finds[id])
          .map((file) => (
            <FindPanel
              key={file.id}
              scheduler={scheduler}
              file={file}
              visible={active?.id === file.id && !rendered}
              focusRequest={finds[file.id]}
              close={() => dismissFind(file.id)}
              open={session.openHit}
            />
          ))}
        {active ? (
          <EditorDocumentView
            document={active}
            dark={theme.theme === "dark"}
            palette={theme.palette}
            wordWrap={wordWrap}
            change={tabs.change}
            save={() => void tabs.save()}
            cursor={presentation.setCursor}
            clearJump={presentation.clearJump}
            jump={jump?.hit.entry.path === active.entry.path ? jump : undefined}
            preview={
              markdown
                ? {
                    visible: rendered,
                    setVisible: (value) =>
                      presentation.renderMarkdown(active.id, value),
                  }
                : undefined
            }
          />
        ) : (
          empty
        )}
      </div>
    </WorkspaceDropTarget>
  );
}
