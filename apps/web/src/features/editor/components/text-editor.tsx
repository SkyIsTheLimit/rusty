import "./editor-colors.css";
import { editorAppearance, languageFor } from "./editor-syntax";
import { notifyError } from "@/lib/notify-error";
import type { ThemePalette } from "@/lib/use-theme";
import { Compartment, EditorSelection, EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { basicSetup } from "codemirror";
import { use, useEffect, useRef } from "react";
import { EditorHistoryContext } from "./editor-history-provider";

import type { Text } from "@codemirror/state";
import type {
  EditorDocument,
  EditorJump,
} from "@/features/editor/utils/document";

type Props = {
  document: EditorDocument;
  dark: boolean;
  palette: ThemePalette;
  wordWrap: boolean;
  change: (path: string, draft: Text) => void;
  save: () => void;
  cursor: (value: { line: number; column: number }) => void;

  jump?: EditorJump;
  clearJump: () => void;
};

const bindings = new Compartment();
const appearance = new Compartment();
const language = new Compartment();
const wrapping = new Compartment();

export function TextEditor({
  document,
  dark,
  palette,
  wordWrap,
  change,
  save,
  cursor,

  jump,
  clearJump,
}: Props) {
  const history = use(EditorHistoryContext);
  const parent = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ change, save, cursor, clearJump });
  callbacks.current = { change, save, cursor, clearJump };
  const liveView = useRef<EditorView>(null);

  const path = document.entry.path;
  const id = document.id;

  useEffect(() => {
    if (!parent.current) return;
    function reportCursor(state: EditorState) {
      const pos = state.selection.main.head;
      const line = state.doc.lineAt(pos);
      callbacks.current.cursor({
        line: line.number,
        column: pos - line.from + 1,
      });
    }
    const listeners = [
      keymap.of([
        {
          key: "Mod-s",
          run: () => {
            callbacks.current.save();
            return true;
          },
        },
      ]),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) callbacks.current.change(path, update.state.doc);
        if (update.selectionSet || update.docChanged)
          reportCursor(update.state);
      }),
    ];
    const cached = history?.read(id);
    const state =
      cached ??
      EditorState.create({
        doc: document.draft,
        extensions: [
          basicSetup,
          language.of([]),
          appearance.of(editorAppearance(palette, dark)),

          EditorState.readOnly.of(document.separator === null),
          wrapping.of(wordWrap ? EditorView.lineWrapping : []),
          EditorView.contentAttributes.of({ "aria-label": "File contents" }),
          bindings.of(listeners),
        ],
      });
    const view = new EditorView({ state, parent: parent.current });
    liveView.current = view;
    reportCursor(view.state);
    if (cached) view.dispatch({ effects: bindings.reconfigure(listeners) });
    return () => {
      liveView.current = null;
      history?.write(id, view.state);
      view.destroy();
    };
    // Reuse CodeMirror's per-file state on tab switches, while saving live callbacks by ref.
  }, [id, path, history]);

  useEffect(() => {
    liveView.current?.dispatch({
      effects: appearance.reconfigure(editorAppearance(palette, dark)),
    });
  }, [id, dark, palette]);

  useEffect(() => {
    const view = liveView.current;
    if (view && view.lineWrapping !== wordWrap) {
      view.dispatch({
        effects: wrapping.reconfigure(wordWrap ? EditorView.lineWrapping : []),
      });
    }
  }, [id, wordWrap]);

  const filename = document.entry.name;
  useEffect(() => {
    const view = liveView.current;
    const description = languageFor(filename);
    if (
      !view ||
      !description ||
      description.support === language.get(view.state)
    )
      return;
    void description
      .load()
      .then((support) => {
        if (liveView.current === view) {
          view.dispatch({ effects: language.reconfigure(support) });
        }
      })
      .catch(() => {
        if (liveView.current === view) {
          notifyError(
            undefined,
            `Could not load ${description.name} highlighting. You can still edit the file.`,
          );
        }
      });
  }, [id, filename]);

  useEffect(() => {
    const view = liveView.current;
    if (!view || !jump) return;
    const { hit, focusEditor } = jump;
    if (hit.from === undefined || hit.to === undefined) return;
    const fresh =
      hit.revision !== undefined
        ? hit.revision === document.revision && hit.documentId === id
        : document.revision === 0 &&
          hit.stamp?.modified === document.stamp.modified &&
          hit.stamp?.size === document.stamp.size;
    if (!fresh || hit.to > view.state.doc.length) {
      callbacks.current.clearJump();
      return;
    }
    view.dispatch({
      selection: EditorSelection.range(hit.to, hit.from),
      scrollIntoView: true,
    });
    if (focusEditor) view.focus();
    callbacks.current.clearJump();
  }, [id, jump]);

  return (
    <div
      className="rusty-editor min-h-32 min-w-0 flex-1 overflow-auto font-mono text-sm [&>.cm-editor]:min-h-full"
      ref={parent}
    />
  );
}
