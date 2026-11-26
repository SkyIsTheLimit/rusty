import { Button } from "@/components/ui/button";
import { FileText, FolderOpen } from "lucide-react";
import { useRecentLabels } from "../hooks/use-recent-labels";
import type { RecentEntry } from "../utils/recent-workspace";
import { RecentList, type RecentScreenProps } from "./recent-list";
import { WorkspaceEmpty } from "./workspace-empty";

export function StartScreen({
  folderSupported,
  openSupported,
  theme,
  picking,
  recent,
  respectGitignore,
  refreshRequest,
  choose,
  clearRecent,
}: RecentScreenProps & {
  folderSupported: boolean;
  openSupported: boolean;
  choose: (choice: "folder" | "open" | RecentEntry) => void;
}) {
  const labels = useRecentLabels(recent, respectGitignore, refreshRequest);
  return (
    <WorkspaceEmpty
      theme={theme}
      title="Open a file or folder"
      description="Drop a file or folder here. Your files stay on this device."
    >
      <div className="flex flex-wrap justify-start gap-2">
        {folderSupported && (
          <Button
            type="button"
            disabled={picking}
            onClick={() => choose("folder")}
          >
            <FolderOpen aria-hidden="true" />
            Open Folder
          </Button>
        )}
        {openSupported && (
          <Button
            type="button"
            variant="outline"
            disabled={picking}
            onClick={() => choose("open")}
          >
            <FileText aria-hidden="true" />
            Open File
          </Button>
        )}
      </div>
      {recent.length > 0 && (
        <section
          aria-label="Recent files and folders"
          className="mt-8 grid w-full grid-cols-1 gap-5 text-left"
        >
          <RecentList
            title="Recent Folders"
            emptyMessage="No recent folders"
            fallbackName="Folder"
            icon={FolderOpen}
            labels={labels}
            entries={recent.filter(({ handle }) => handle.kind === "directory")}
            open={folderSupported && !picking ? choose : undefined}
            clear={picking ? undefined : () => clearRecent("directory")}
          />
          <RecentList
            title="Recent Files"
            emptyMessage="No recent files"
            fallbackName="File"
            icon={FileText}
            labels={labels}
            entries={recent.filter(({ handle }) => handle.kind === "file")}
            open={openSupported && !picking ? choose : undefined}
            clear={picking ? undefined : () => clearRecent("file")}
          />
        </section>
      )}
    </WorkspaceEmpty>
  );
}
