import {
  defaultHighlightStyle,
  HighlightStyle,
  LanguageDescription,
  syntaxHighlighting,
} from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { oneDarkHighlightStyle } from "@codemirror/theme-one-dark";
import { EditorView } from "@codemirror/view";
import {
  githubDarkStyle,
  githubLightStyle,
} from "@uiw/codemirror-theme-github";
import {
  solarizedDarkStyle,
  solarizedLightStyle,
} from "@uiw/codemirror-theme-solarized";
import type { ThemePalette } from "@/lib/use-theme";
import { catppuccinLatte, catppuccinMocha } from "./catppuccin-syntax";

export function languageFor(filename: string) {
  return (
    LanguageDescription.matchFilename(languages, filename) ??
    LanguageDescription.matchFilename(languages, filename.toLowerCase())
  );
}

const base = {
  light: EditorView.theme({}, { dark: false }),
  dark: EditorView.theme({}, { dark: true }),
};

// Only use syntax styles here; editor-colors.css owns the editor surfaces.
const highlight = {
  default: {
    light: syntaxHighlighting(defaultHighlightStyle),
    dark: syntaxHighlighting(oneDarkHighlightStyle),
  },
  catppuccin: {
    light: syntaxHighlighting(catppuccinLatte),
    dark: syntaxHighlighting(catppuccinMocha),
  },
  graphite: {
    light: syntaxHighlighting(HighlightStyle.define(githubLightStyle)),
    dark: syntaxHighlighting(HighlightStyle.define(githubDarkStyle)),
  },
  "amber-minimal": {
    light: syntaxHighlighting(HighlightStyle.define(solarizedLightStyle)),
    dark: syntaxHighlighting(HighlightStyle.define(solarizedDarkStyle)),
  },
} satisfies Record<ThemePalette, typeof base>;

export function editorAppearance(palette: ThemePalette, dark: boolean) {
  const mode = dark ? "dark" : "light";
  return [base[mode], highlight[palette][mode]];
}
