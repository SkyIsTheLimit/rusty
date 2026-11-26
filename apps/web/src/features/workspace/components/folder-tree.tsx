import { use } from "react";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FileEntry, FolderEntry, WorkspaceEntry } from "@rusty/core";
import { useOrderedEntries } from "../hooks/use-ordered-entries";
import type { GitIgnore } from "../utils/git-ignore";
import type { HighlightRange } from "../utils/path-highlights";
import { FolderEntries, type TreeEntry } from "./folder-entries-context";
import { TreeEntryName } from "./tree-entry-name";
import { TreeFolder } from "./tree-folder";

const emptyEntries: TreeEntry[] = [];

type EntryProps = {
  entries?: TreeEntry[];
  list: (entry: FolderEntry) => Promise<WorkspaceEntry[]>;
  selected: string;
  open: (entry: FileEntry) => void;
  gitIgnore?: GitIgnore;
  highlights?: ReadonlyMap<string, HighlightRange[]>;
};

export function FolderTree({
  entries,
  selected,
  open,
  list,
  highlights,
  gitIgnore,
}: EntryProps) {
  const branchEntries = use(FolderEntries);
  const rows = useOrderedEntries(
    entries ?? branchEntries ?? emptyEntries,
    gitIgnore,
  );
  return (
    <ul
      className={
        branchEntries ? "ml-3 border-l border-border/70 pl-1" : undefined
      }
    >
      {rows.map(({ entry, ignored }) => (
        <li key={entry.path}>
          {entry.kind !== "file" ? (
            <TreeFolder
              entry={entry}
              highlights={highlights?.get(entry.path)}
              ignored={ignored}
              loadChildren={
                entry.kind === "directory" ? () => list(entry) : undefined
              }
              filtered={entry.kind === "branch" ? entry.children : undefined}
            >
              <FolderTree
                list={list}
                selected={selected}
                open={open}
                highlights={highlights}
                gitIgnore={gitIgnore}
              />
            </TreeFolder>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              type="button"
              title={entry.path}
              aria-label={entry.name}
              aria-current={entry.path === selected ? "true" : undefined}
              className="group/file h-7 w-full justify-start gap-1.5 rounded-sm pl-6 font-normal aria-current:bg-sidebar-accent aria-current:text-sidebar-accent-foreground aria-current:hover:bg-sidebar-accent aria-current:hover:text-sidebar-accent-foreground dark:aria-current:hover:bg-sidebar-accent"
              onClick={() => open(entry)}
            >
              <FileText
                aria-hidden="true"
                className="shrink-0 text-muted-foreground group-aria-current/file:text-inherit"
              />
              <TreeEntryName
                name={entry.name}
                path={entry.path}
                ignored={ignored}
                ranges={highlights?.get(entry.path)}
              />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
