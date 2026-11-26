import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FileEntry, FolderEntry, WorkspaceEntry } from "@rusty/core";
import { TreeFolder } from "./tree-folder";

type EntryProps = {
  entries: WorkspaceEntry[];
  list: (entry: FolderEntry) => Promise<WorkspaceEntry[]>;
  selected: string;
  open: (entry: FileEntry) => void;
  nested?: boolean;
};

export function FolderTree({
  entries,
  selected,
  open,
  list,
  nested,
}: EntryProps) {
  return (
    <ul className={nested ? "ml-3 border-l border-border/70 pl-1" : undefined}>
      {entries.map((entry) => (
        <li key={entry.path}>
          {entry.kind === "directory" ? (
            <TreeFolder
              entry={entry}
              list={list}
              renderChildren={(children) => (
                <FolderTree
                  entries={children}
                  list={list}
                  selected={selected}
                  open={open}
                  nested
                />
              )}
            />
          ) : (
            <Button
              variant="ghost"
              size="sm"
              type="button"
              title={entry.path}
              aria-current={entry.path === selected ? "true" : undefined}
              className="group/file h-7 w-full justify-start gap-1.5 rounded-sm pl-6 font-normal aria-current:bg-sidebar-accent aria-current:text-sidebar-accent-foreground aria-current:hover:bg-sidebar-accent aria-current:hover:text-sidebar-accent-foreground dark:aria-current:hover:bg-sidebar-accent"
              onClick={() => open(entry)}
            >
              <FileText
                aria-hidden="true"
                className="shrink-0 text-muted-foreground group-aria-current/file:text-inherit"
              />
              <span className="truncate">{entry.name}</span>
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
