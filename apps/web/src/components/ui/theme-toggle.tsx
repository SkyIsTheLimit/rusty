import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { nextTheme, type ThemeMode } from "@/lib/use-theme";

const themes = {
  light: { icon: Sun, label: "Light" },
  dark: { icon: Moon, label: "Dark" },
  system: { icon: Monitor, label: "System" },
};

export function ThemeToggle({
  mode,
  toggle,
}: {
  mode: ThemeMode;
  toggle: () => void;
}) {
  const { icon: Icon, label } = themes[mode];
  const name = `Theme: ${label}. Switch to ${themes[nextTheme[mode]].label}.`;

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={name}
      title={name}
      onClick={toggle}
    >
      <Icon aria-hidden="true" />
    </Button>
  );
}
