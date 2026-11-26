import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import { Menubar } from "@base-ui/react/menubar";
import { Separator } from "@base-ui/react/separator";
import { EditorMenu, editorMenuItemStyle } from "./editor-menu";

import { EditorSubmenu, type EditorSubmenuGroup } from "./editor-submenu";

const shortcutStyle =
  "shrink-0 font-sans text-xs whitespace-nowrap tracking-wider text-muted-foreground";

type Item = {
  label: string;
  select: () => void;
  disabled?: boolean;
  shortcut?: string;
  keys?: string;
};

type Checkbox = {
  label: string;
  checked: boolean;
  setChecked: (checked: boolean) => void;
  shortcut?: string;
  keys?: string;
};

type Submenu = {
  label: string;
  groups: EditorSubmenuGroup[];
  emptyLabel: string;
  disabled?: boolean;
};

export function EditorMenubar({
  menus,
  extraMenu,
  leading,
  trailing,
}: {
  menus: { label: string; items: (Item | Submenu | Checkbox | null)[] }[];
  extraMenu?: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <header className="flex shrink-0 items-center justify-between border-b bg-card px-2 py-0.5">
      <div className="flex items-center gap-1">
        {leading}
        <Menubar aria-label="Editor menu" className="flex items-center gap-0.5">
          {menus.map(({ label, items }) => (
            <EditorMenu key={label} label={label}>
              {items.map((item, index) =>
                item == null ? (
                  <Separator key={index} className="my-1 h-px bg-border" />
                ) : "groups" in item ? (
                  <EditorSubmenu key={item.label} {...item} />
                ) : "checked" in item ? (
                  <Menu.CheckboxItem
                    key={item.label}
                    className={editorMenuItemStyle}
                    checked={item.checked}
                    onCheckedChange={item.setChecked}
                    aria-keyshortcuts={item.keys}
                    closeOnClick
                  >
                    {item.label}
                    <span
                      className="flex items-center gap-2"
                      aria-hidden="true"
                    >
                      <Menu.CheckboxItemIndicator>
                        <Check className="size-4" />
                      </Menu.CheckboxItemIndicator>
                      {item.shortcut && (
                        <kbd className={shortcutStyle}>{item.shortcut}</kbd>
                      )}
                    </span>
                  </Menu.CheckboxItem>
                ) : (
                  <Menu.Item
                    key={item.label}
                    className={editorMenuItemStyle}
                    disabled={item.disabled}
                    label={item.label}
                    aria-keyshortcuts={item.keys}
                    onClick={item.select}
                  >
                    {item.label}
                    {item.shortcut && (
                      <kbd aria-hidden="true" className={shortcutStyle}>
                        {item.shortcut}
                      </kbd>
                    )}
                  </Menu.Item>
                ),
              )}
            </EditorMenu>
          ))}
          {extraMenu}
        </Menubar>
      </div>
      {trailing}
    </header>
  );
}
