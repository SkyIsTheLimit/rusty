import { FileText } from "lucide-react";
import { useRecentLabels } from "../hooks/use-recent-labels";
import type { RecentEntry } from "../utils/recent-workspace";
import { RecentList, type RecentScreenProps } from "./recent-list";
import { WorkspaceEmpty } from "./workspace-empty";

export function FolderEmptyState({
  root,
  openSupported,
  theme,
  picking,
  recent,
  respectGitignore,
  refreshRequest,
  choose,
  clearRecent,
}: RecentScreenProps & {
  root: FileSystemDirectoryHandle;
  openSupported: boolean;
  choose: (entry: RecentEntry) => void;
}) {
  const labels = useRecentLabels(
    recent,
    respectGitignore,
    refreshRequest,
    root,
  );
  const entries = recent.filter(({ id }) => labels.has(id));
  return (
    <WorkspaceEmpty
      theme={theme}
      title="Choose a file"
      description="Select a file in the Explorer or drop one here."
    >
      <section
        aria-label="Recent workspace items"
        className="mt-4 grid w-full grid-cols-1 gap-5 text-left"
      >
        <RecentList
          title="Recent Files"
          emptyMessage="No recent files"
          fallbackName="File"
          icon={FileText}
          labels={labels}
          entries={entries}
          open={openSupported && !picking ? choose : undefined}
          clear={
            picking
              ? undefined
              : () =>
                  clearRecent(
                    "file",
                    entries.map(({ id }) => id),
                  )
          }
        />
      </section>
    </WorkspaceEmpty>
  );
}
