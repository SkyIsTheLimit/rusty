import { Menu } from "@base-ui/react/menu";
import { Check } from "lucide-react";

import {
  isThemePalette,
  themePalettes,
  type ThemePalette,
} from "@/lib/use-theme";
import { EditorMenu, editorMenuItemStyle } from "./editor-menu";

export function ThemePaletteMenu({
  value,
  onChange,
}: {
  value: ThemePalette;
  onChange: (palette: ThemePalette) => void;
}) {
  return (
    <EditorMenu label="Themes">
      <Menu.RadioGroup
        value={value}
        onValueChange={(next: unknown) => {
          if (isThemePalette(next)) onChange(next);
        }}
      >
        {themePalettes.map((option) => (
          <Menu.RadioItem
            className={editorMenuItemStyle}
            key={option.value}
            value={option.value}
          >
            {option.label}
            <Menu.RadioItemIndicator>
              <Check className="size-4" aria-hidden="true" />
            </Menu.RadioItemIndicator>
          </Menu.RadioItem>
        ))}
      </Menu.RadioGroup>
    </EditorMenu>
  );
}
