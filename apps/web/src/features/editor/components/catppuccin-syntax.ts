import { flavors, type CatppuccinFlavor } from "@catppuccin/palette";
import { HighlightStyle } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";

// Token families follow the Catppuccin CodeMirror port (MIT).
// https://github.com/catppuccin/codemirror
function catppuccin({ colors }: CatppuccinFlavor) {
  const {
    mauve,
    blue,
    peach,
    red,
    yellow,
    sky,
    teal,
    pink,
    overlay2,
    lavender,
    green,
    text,
  } = colors;
  return HighlightStyle.define([
    { tag: t.keyword, color: mauve.hex },
    {
      tag: [t.name, t.definition(t.name), t.deleted, t.character, t.macroName],
      color: text.hex,
    },
    {
      tag: [
        t.function(t.variableName),
        t.function(t.propertyName),
        t.propertyName,
        t.labelName,
      ],
      color: blue.hex,
    },
    {
      tag: [t.color, t.constant(t.name), t.standard(t.name), t.bool, t.number],
      color: peach.hex,
    },
    { tag: [t.self, t.atom, t.invalid], color: red.hex },
    {
      tag: [t.typeName, t.className, t.changed, t.annotation, t.namespace],
      color: yellow.hex,
    },
    { tag: t.operator, color: sky.hex },
    { tag: t.url, color: teal.hex },
    { tag: [t.escape, t.regexp], color: pink.hex },
    {
      tag: [t.meta, t.punctuation, t.separator, t.comment],
      color: overlay2.hex,
    },
    { tag: t.strong, fontWeight: "bold" },
    { tag: t.emphasis, fontStyle: "italic" },
    { tag: t.strikethrough, textDecoration: "line-through" },
    { tag: t.link, color: blue.hex, textDecoration: "underline" },
    { tag: t.heading, fontWeight: "bold", color: blue.hex },
    { tag: t.special(t.variableName), color: lavender.hex },
    { tag: [t.processingInstruction, t.string, t.inserted], color: green.hex },
  ]);
}

export const catppuccinLatte = catppuccin(flavors.latte);
export const catppuccinMocha = catppuccin(flavors.mocha);
