import { SearchControls, type PanelProps } from "./search-controls";
export function WorkspaceSearchPane(props: PanelProps) {
  return (
    <aside
      aria-label={props.mode === "files" ? "Find file" : "Workspace Search"}
      className="flex min-h-0 min-w-0 flex-col gap-3 overflow-auto border-l p-3"
    >
      <SearchControls {...props} />
    </aside>
  );
}
