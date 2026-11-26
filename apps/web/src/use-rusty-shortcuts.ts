import { useEffect } from "react";

export function useRustyShortcuts({
  mac,
  settingsOpen,
  findFile,
  searchWorkspace,
  toggleWordWrap,
}: {
  mac: boolean;
  settingsOpen: boolean;
  findFile?: () => void;
  searchWorkspace?: () => void;
  toggleWordWrap: () => void;
}) {
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (settingsOpen || event.isComposing) return;
      if (
        mac &&
        event.altKey &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.shiftKey &&
        event.code === "KeyZ"
      ) {
        // On macOS, Option+Z produces Ω on a US layout, so match the key code.
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) toggleWordWrap();
        return;
      }
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.altKey ||
        event.key.toLowerCase() !== "f"
      )
        return;
      const action = event.shiftKey ? searchWorkspace : findFile;
      if (!action) return;
      event.preventDefault();
      event.stopPropagation();
      action();
    }
    window.addEventListener("keydown", shortcut, true);
    return () => window.removeEventListener("keydown", shortcut, true);
  }, [findFile, mac, searchWorkspace, settingsOpen, toggleWordWrap]);
}
