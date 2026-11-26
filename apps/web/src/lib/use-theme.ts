import { useEffect, useState } from "react";

const preference = "(prefers-color-scheme: dark)";
export const themePalettes = [
  { value: "default", label: "Default" },
  { value: "catppuccin", label: "Catppuccin" },
  { value: "graphite", label: "Graphite" },
  { value: "amber-minimal", label: "Amber Minimal" },
] as const;

export type ThemePalette = (typeof themePalettes)[number]["value"];

export function isThemePalette(value: unknown): value is ThemePalette {
  return themePalettes.some((palette) => palette.value === value);
}
export type ThemeMode = "light" | "dark" | "system";
export const nextTheme: Record<ThemeMode, ThemeMode> = {
  light: "dark",
  dark: "system",
  system: "light",
};

function defaultMode(): ThemeMode {
  try {
    const saved = localStorage.getItem("rusty.theme");
    if (saved === "light" || saved === "dark" || saved === "system")
      return saved;
  } catch {
    /* Private browsing can disable storage. */
  }
  return "system";
}

function defaultPalette(): ThemePalette {
  try {
    const saved = localStorage.getItem("rusty.palette");
    if (isThemePalette(saved)) return saved;
  } catch {
    /* Private browsing can disable storage. */
  }
  return "default";
}

export function useTheme() {
  const [mode, setMode] = useState(defaultMode);
  const [palette, setPalette] = useState(defaultPalette);
  const [systemDark, setSystemDark] = useState(
    () => matchMedia(preference).matches,
  );
  const theme = mode === "system" ? (systemDark ? "dark" : "light") : mode;

  useEffect(() => {
    const media = matchMedia(preference);
    const update = () => setSystemDark(media.matches);
    media.addEventListener("change", update);
    update();
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem("rusty.theme", mode);
    } catch {
      /* Theme remains active for this tab. */
    }
  }, [mode]);

  useEffect(() => {
    document.documentElement.dataset.palette = palette;
    try {
      localStorage.setItem("rusty.palette", palette);
    } catch {
      /* Palette remains active for this tab. */
    }
  }, [palette]);

  return {
    mode,
    palette,
    setPalette,
    theme,
    toggleTheme: () => setMode((current) => nextTheme[current]),
  };
}
