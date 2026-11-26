import { Menu } from "@base-ui/react/menu";
import { ChevronRight } from "lucide-react";
import { editorMenuItemStyle } from "./editor-menu";

export type EditorSubmenuItem = {
  id: string;
  label: string;
  select: () => void;
  disabled?: boolean;
};

export type EditorSubmenuGroup = {
  label: string;
  items: EditorSubmenuItem[];
};

export function EditorSubmenu({
  label,
  groups,
  emptyLabel,
  disabled,
}: {
  label: string;
  groups: EditorSubmenuGroup[];
  emptyLabel: string;
  disabled?: boolean;
}) {
  return (
    <Menu.SubmenuRoot>
      <Menu.SubmenuTrigger
        className={
          editorMenuItemStyle +
          " data-popup-open:bg-accent data-popup-open:text-accent-foreground"
        }
        label={label}
        disabled={disabled}
      >
        {label}
        <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
      </Menu.SubmenuTrigger>
      <Menu.Portal>
        <Menu.Positioner
          align="start"
          side="right"
          sideOffset={4}
          className="z-50"
        >
          <Menu.Popup className="min-w-48 max-w-72 rounded-md border bg-popover p-1 text-popover-foreground shadow-md outline-none">
            {groups.map(({ label, items }) => (
              <Menu.Group
                key={label}
                className="not-first:mt-1 not-first:border-t not-first:pt-1"
              >
                <Menu.GroupLabel className="px-2 py-1 text-xs text-muted-foreground">
                  {label}
                </Menu.GroupLabel>
                {items.map((item) => (
                  <Menu.Item
                    key={item.id}
                    className={editorMenuItemStyle}
                    label={item.label}
                    disabled={item.disabled}
                    onClick={item.select}
                    title={item.label}
                  >
                    <span className="truncate">{item.label}</span>
                  </Menu.Item>
                ))}
              </Menu.Group>
            ))}
            {groups.length === 0 && (
              <Menu.Item className={editorMenuItemStyle} disabled>
                {emptyLabel}
              </Menu.Item>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.SubmenuRoot>
  );
}
