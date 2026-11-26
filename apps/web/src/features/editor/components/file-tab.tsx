import { ContextMenu } from "@base-ui/react/context-menu";
import { Button } from "@/components/ui/button";
import { editorMenuItemStyle } from "@/components/ui/editor-menu";
import { dirty, type EditorDocument } from "../utils/document";

const tabButtonStyle =
  "group-data-[active=true]/tab:hover:bg-transparent group-data-[active=true]/tab:hover:text-inherit dark:group-data-[active=true]/tab:hover:bg-transparent";

export function FileTab({
  document,
  active,
  select,
  close,
  closeOthers,
  canCloseOthers,
  saving,
}: {
  document: EditorDocument;
  active: boolean;
  select: () => void;
  close: () => void;
  closeOthers: () => void;
  canCloseOthers: boolean;
  saving: boolean;
}) {
  const { path, name } = document.entry;
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger
        className="group/tab flex shrink-0 items-center border-r data-[active=true]:bg-accent data-[active=true]:text-accent-foreground"
        data-active={active}
      >
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className={tabButtonStyle}
          title={path}
          aria-current={active ? "page" : undefined}
          onClick={select}
        >
          {name}
          {dirty(document) ? " •" : ""}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className={tabButtonStyle}
          aria-label={`Close ${name}`}
          onClick={close}
          disabled={saving}
        >
          ×
        </Button>
      </ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Positioner className="z-50">
          <ContextMenu.Popup
            aria-label={`Actions for ${name}`}
            className="min-w-36 rounded-md border bg-popover p-1 text-popover-foreground shadow-md outline-none"
          >
            <ContextMenu.Item
              className={editorMenuItemStyle}
              disabled={saving}
              onClick={close}
            >
              Close
            </ContextMenu.Item>
            <ContextMenu.Item
              className={editorMenuItemStyle}
              disabled={saving || !canCloseOthers}
              onClick={closeOthers}
            >
              Close Others
            </ContextMenu.Item>
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}
