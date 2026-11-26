import { Button } from "@/components/ui/button";
import type { FileEntry, Workspace } from "@rusty/core";
import { notifyError } from "@/lib/notify-error";
import { RefreshCw, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FolderTree } from "./folder-tree";

export function WorkspaceExplorer({
  workspace,
  selected,
  open,
  findFile,
  refreshRequest,
}: {
  workspace?: Workspace;
  selected: string;
  open: (entry: FileEntry) => void;
  findFile: () => void;
  refreshRequest: number;
}) {
  const [entries, setEntries] = useState(() => workspace?.entries ?? []);
  const [listingVersion, setListingVersion] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const lastRefresh = useRef(refreshRequest);
  useEffect(() => {
    if (lastRefresh.current === refreshRequest || refreshing) return;
    lastRefresh.current = refreshRequest;
    void refresh();
  }, [refreshRequest, refreshing]);

  async function refresh() {
    if (!workspace || refreshing) return;
    setRefreshing(true);
    try {
      setEntries(
        await workspace.list({
          kind: "directory",
          handle: workspace.root,
          name: workspace.name,
          path: "",
        }),
      );
      setListingVersion((version) => version + 1);
    } catch (error) {
      notifyError(error, "Could not refresh the folder.");
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <aside
      aria-label="Workspace files"
      className="max-h-32 shrink-0 overflow-auto border-b bg-sidebar p-2 md:h-full md:max-h-none md:border-b-0"
    >
      <div className="flex items-center justify-between gap-1">
        <h2 className="truncate pl-1.5 text-sm font-normal">
          {workspace?.name || "Explorer"}
        </h2>
        {workspace && (
          <div className="flex">
            <Button
              aria-label="Find file"
              title="Find file"
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={findFile}
            >
              <Search aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Refresh files"
              title="Refresh files"
              disabled={refreshing}
              onClick={() => void refresh()}
            >
              <RefreshCw aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
      {workspace ? (
        <FolderTree
          key={listingVersion}
          entries={entries}
          list={workspace.list}
          selected={selected}
          open={open}
        />
      ) : (
        <p>No folder open</p>
      )}
    </aside>
  );
}
