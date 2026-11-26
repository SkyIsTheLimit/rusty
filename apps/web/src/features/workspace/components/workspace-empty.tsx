import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { FileText, FolderOpen } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { RecentEntry } from "../utils/recent-workspace";
import rustyDark from "../../../../../../assets/rusty-logo-dark.svg?no-inline";
import rustyLight from "../../../../../../assets/rusty-logo-light.svg?no-inline";

export function WorkspaceEmpty({
  folderSupported,
  openSupported,
  workspaceOpen,
  theme,
  picking,
  recent,
  choose,
}: {
  folderSupported: boolean;
  openSupported: boolean;
  workspaceOpen: boolean;
  theme: "light" | "dark";
  picking: boolean;
  recent: RecentEntry[];
  choose: (mode: "folder" | "open" | RecentEntry) => void;
}) {
  return (
    <Empty>
      <EmptyHeader className="w-full max-w-xs items-start text-left">
        {!workspaceOpen && (
          <img
            src={theme === "dark" ? rustyDark : rustyLight}
            width={160}
            height={55}
            alt="Rusty"
            className="mb-4 h-auto w-40 max-w-full"
          />
        )}
        <div className="flex items-start gap-3 text-left">
          <EmptyMedia variant="icon" className="relative top-2">
            <FolderOpen aria-hidden="true" />
          </EmptyMedia>
          <div className="grid gap-1">
            <EmptyTitle role="heading" aria-level={1} className="text-base">
              {workspaceOpen ? "Choose a file" : "Open a file or folder"}
            </EmptyTitle>
            <EmptyDescription>
              {workspaceOpen
                ? "Select a file in the Explorer to start editing."
                : "Your files stay on this device."}
            </EmptyDescription>
          </div>
        </div>
      </EmptyHeader>
      {!workspaceOpen && (
        <EmptyContent className="max-w-xs items-start text-left">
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
              className="mt-12 w-full text-left"
            >
              <h2 className="mb-4 border-b pb-2 text-xs font-medium text-muted-foreground">
                Recent
              </h2>
              <ul>
                {recent.map((entry) => {
                  const folder = entry.handle.kind === "directory";
                  const Icon = folder ? FolderOpen : FileText;
                  const name =
                    entry.handle.name || (folder ? "Folder" : "File");
                  return (
                    <li key={entry.id}>
                      <Button
                        variant="ghost"
                        className="w-full justify-start px-0"
                        aria-label={`Reopen ${name}`}
                        disabled={
                          picking ||
                          (folder ? !folderSupported : !openSupported)
                        }
                        onClick={() => choose(entry)}
                      >
                        <Icon aria-hidden="true" />
                        <span className="truncate">{name}</span>
                        <span className="ml-auto text-xs text-muted-foreground">
                          {folder ? "Folder" : "File"}
                        </span>
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </EmptyContent>
      )}
    </Empty>
  );
}
