import { notifyError } from "@/lib/notify-error";
import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronRight, Folder, FolderOpen } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { FolderEntry } from "@rusty/core";
import type { HighlightRange } from "../utils/path-highlights";
import { FolderEntries, type TreeEntry } from "./folder-entries-context";
import { TreeEntryName } from "./tree-entry-name";

export function TreeFolder({
  entry,
  loadChildren,
  filtered,
  highlights,
  ignored,
  children,
}: {
  entry: Pick<FolderEntry, "name" | "path">;
  loadChildren?: () => Promise<TreeEntry[]>;
  filtered?: TreeEntry[];
  highlights?: HighlightRange[];
  ignored: boolean;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(Boolean(filtered));
  const [loadedEntries, setLoadedEntries] = useState<TreeEntry[]>();
  const visibleChildren = filtered ?? loadedEntries;
  const [loading, setLoading] = useState(false);

  async function toggle() {
    const next = !expanded;
    setExpanded(next);
    if (!next || !loadChildren || loadedEntries || loading) return;
    setLoading(true);
    try {
      setLoadedEntries(await loadChildren());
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
        aria-label={entry.name}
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
        <TreeEntryName
          name={entry.name}
          path={entry.path}
          ignored={ignored}
          ranges={highlights}
        />
      </Button>
      <div hidden={!expanded}>
        {loading ? (
          <small className="ml-8 text-muted-foreground" role="status">
            Loading…
          </small>
        ) : visibleChildren?.length ? (
          <FolderEntries value={visibleChildren}>{children}</FolderEntries>
        ) : (
          <small className="ml-8 text-muted-foreground">Empty</small>
        )}
      </div>
    </>
  );
}
