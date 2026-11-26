export { EditorStatus } from "./components/editor-status";
export { EditorTabs } from "./components/editor-tabs";
export { useDocuments } from "./hooks/use-documents";
export { dirty, type EditorDocument, type EditorJump } from "./utils/document";

export async function loadTextEditor() {
  const { TextEditor } = await import("./components/text-editor");
  return { default: TextEditor };
}

export { MarkdownSwitch } from "./components/markdown-switch";

export async function loadMarkdownPreview() {
  const { MarkdownPreview } = await import("./components/markdown-preview");
  return { default: MarkdownPreview };
}
