import { notifyError } from "@/lib/notify-error";
import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronRight, Folder, FolderOpen } from "lucide-react";
import { useState, type ReactNode } from "react";
import { type FolderEntry, type WorkspaceEntry } from "@rusty/core";

export function TreeFolder({
  entry,
  list,
  renderChildren,
}: {
  entry: FolderEntry;
  list: (entry: FolderEntry) => Promise<WorkspaceEntry[]>;
  renderChildren: (entries: WorkspaceEntry[]) => ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const [children, setChildren] = useState<WorkspaceEntry[]>();
  const [loading, setLoading] = useState(false);

  async function toggle() {
    const next = !expanded;
    setExpanded(next);
    if (!next || children || loading) return;
    setLoading(true);
    try {
      setChildren(await list(entry));
    } catch (error) {
      notifyError(error, "Cannot read folder.");
      setExpanded(false);
    } finally {
      setLoading(false);
    }
  }

  const Chevron = expanded ? ChevronDown : ChevronRight;
  const Icon = expanded ? FolderOpen : Folder;

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        type="button"
        aria-expanded={expanded}
        className="h-7 w-full justify-start gap-1.5 rounded-sm px-1.5 font-normal aria-expanded:bg-transparent aria-expanded:hover:bg-muted"
        title={entry.path}
        onClick={() => void toggle()}
      >
        <Chevron
          aria-hidden="true"
          className="shrink-0 text-muted-foreground"
        />
        <Icon
          data-folder-icon={expanded ? "open" : "closed"}
          aria-hidden="true"
          className="shrink-0 text-muted-foreground"
        />
        <span className="truncate">{entry.name}</span>
      </Button>
      <div hidden={!expanded}>
        {loading ? (
          <small className="ml-8 text-muted-foreground" role="status">
            Loading…
          </small>
        ) : children?.length ? (
          renderChildren(children)
        ) : (
          <small className="ml-8 text-muted-foreground">Empty</small>
        )}
      </div>
    </>
  );
}
