import type { ReactNode } from "react";
import { Menu } from "@base-ui/react/menu";
import { Menubar } from "@base-ui/react/menubar";
import { Separator } from "@base-ui/react/separator";
import { EditorMenu, editorMenuItemStyle } from "./editor-menu";

type Item = {
  label: string;
  select: () => void;
  disabled?: boolean;
  shortcut?: string;
  keys?: string;
};

export function EditorMenubar({
  menus,
  extraMenu,
  leading,
  trailing,
}: {
  menus: { label: string; items: (Item | null)[] }[];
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
                item ? (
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
                      <kbd
                        aria-hidden="true"
                        className="text-xs text-muted-foreground"
                      >
                        {item.shortcut}
                      </kbd>
                    )}
                  </Menu.Item>
                ) : (
                  <Separator key={index} className="my-1 h-px bg-border" />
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
