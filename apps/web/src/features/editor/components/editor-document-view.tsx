import { lazy, Suspense, type ComponentProps } from "react";
import { MarkdownSwitch } from "./markdown-switch";

const TextEditor = lazy(async () => {
  const { TextEditor } = await import("./text-editor");
  return { default: TextEditor };
});
const MarkdownPreview = lazy(async () => {
  const { MarkdownPreview } = await import("./markdown-preview");
  return { default: MarkdownPreview };
});

type Props = ComponentProps<typeof TextEditor> & {
  preview?: { visible: boolean; setVisible: (visible: boolean) => void };
};

export function EditorDocumentView({ preview, ...editor }: Props) {
  return (
    <>
      {editor.document.separator === null && (
        <p className="border-b px-3 py-2 text-sm">
          Mixed line endings. This file can be viewed but cannot be saved in
          place.
        </p>
      )}
      {preview && (
        <MarkdownSwitch
          rendered={preview.visible}
          setRendered={preview.setVisible}
        />
      )}
      {preview?.visible ? (
        <Suspense fallback={<p role="status">Loading preview…</p>}>
          <MarkdownPreview source={editor.document.draft.toString()} />
        </Suspense>
      ) : (
        <Suspense fallback={<p role="status">Loading editor…</p>}>
          <TextEditor {...editor} />
        </Suspense>
      )}
    </>
  );
}
