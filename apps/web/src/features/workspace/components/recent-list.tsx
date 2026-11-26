import { Button } from "@/components/ui/button";
import type { LucideIcon } from "lucide-react";
import type { RecentLabel } from "../hooks/use-recent-labels";
import { TreeEntryName } from "./tree-entry-name";
import type { RecentEntry } from "../utils/recent-workspace";

export type RecentScreenProps = {
  theme: "light" | "dark";
  picking: boolean;
  recent: RecentEntry[];
  respectGitignore: boolean;
  refreshRequest: number;
  clearRecent: (kind: FileSystemHandleKind, ids?: string[]) => void;
};

export function RecentList({
  title,
  emptyMessage,
  fallbackName,
  icon: Icon,
  entries,
  labels,
  open,
  clear,
}: {
  title: string;
  emptyMessage: string;
  fallbackName: string;
  icon: LucideIcon;
  entries: RecentEntry[];
  labels: ReadonlyMap<string, RecentLabel>;
  open?: (entry: RecentEntry) => void;
  clear?: () => void;
}) {
  return (
    <section aria-label={title} className="min-w-0">
      <div className="mb-1 flex items-center justify-between border-b pb-1">
        <h2 className="text-xs font-medium text-muted-foreground">{title}</h2>
        <Button
          type="button"
          size="xs"
          variant="ghost"
          aria-label={`Clear ${title.toLowerCase()}`}
          disabled={!clear || !entries.length}
          onClick={clear}
        >
          Clear
        </Button>
      </div>
      {entries.length ? (
        <ul>
          {entries.map((entry) => {
            const name = entry.handle.name || fallbackName;
            const label = labels.get(entry.id);
            return (
              <li key={entry.id}>
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full justify-start px-1.5"
                  aria-label={`Reopen ${name}`}
                  title={label?.path || name}
                  disabled={!open}
                  onClick={() => open?.(entry)}
                >
                  <Icon aria-hidden="true" />
                  <TreeEntryName
                    name={name}
                    path={label?.path || name}
                    ignored={label?.ignored ?? false}
                  />
                </Button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-1.5 py-2 text-sm text-muted-foreground">
          {emptyMessage}
        </p>
      )}
    </section>
  );
}
