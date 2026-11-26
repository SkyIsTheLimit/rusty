import { SearchControls, type PanelProps } from "./search-controls";
export function FindPanel(props: PanelProps) {
  return (
    <section
      hidden={!props.visible}
      aria-label={"Find in " + props.file?.entry.name}
      className="absolute top-[var(--find-top,0.5rem)] right-2 z-20 grid w-80 max-w-[calc(100%-1rem)] max-h-[calc(100%-var(--find-top,0.5rem)-0.5rem)] gap-2 overflow-auto rounded-lg border bg-popover p-2 text-popover-foreground shadow-md"
    >
      <SearchControls {...props} />
    </section>
  );
}
