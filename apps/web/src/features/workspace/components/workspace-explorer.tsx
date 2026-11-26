import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { editorMenuItemStyle } from "@/components/ui/editor-menu";
import { Menu } from "@base-ui/react/menu";
import type { FileEntry, Workspace } from "@rusty/core";
import {
  Check,
  Ellipsis,
  LoaderCircle,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useEffect, useRef } from "react";
import type { FileFilterScheduler } from "../hooks/use-file-filter";
import { useWorkspaceExplorer } from "../hooks/use-workspace-explorer";
import { FolderTree } from "./folder-tree";

export function WorkspaceExplorer({
  workspace,
  selected,
  open,
  scheduler,
  refreshRequest,
  refresh,
  respectGitignore,
  setRespectGitignore,
}: {
  workspace?: Workspace;
  selected: string;
  open: (entry: FileEntry) => void;
  scheduler: FileFilterScheduler;
  refreshRequest: number;
  refresh: () => void;
  respectGitignore: boolean;
  setRespectGitignore: (value: boolean) => void;
}) {
  const {
    entries,
    filtered,
    query,
    setQuery,
    filterOpen,
    setFilterOpen,
    refreshing,
    listingVersion,
    gitIgnore,
  } = useWorkspaceExplorer(
    workspace,
    scheduler,
    refreshRequest,
    respectGitignore,
  );
  const filterButton = useRef<HTMLButtonElement>(null);
  const filterInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (filterOpen) filterInput.current?.focus();
  }, [filterOpen]);

  function closeFilter() {
    setFilterOpen(false);
    setQuery("");
    filterButton.current?.focus();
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
              ref={filterButton}
              aria-expanded={filterOpen}
              onClick={() => (filterOpen ? closeFilter() : setFilterOpen(true))}
            >
              <Search aria-hidden="true" />
            </Button>
            <Menu.Root>
              <Menu.Trigger
                render={<Button type="button" variant="ghost" size="icon-sm" />}
                aria-label="Explorer actions"
                title="Explorer actions"
              >
                <Ellipsis aria-hidden="true" />
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner align="end" sideOffset={4} className="z-50">
                  <Menu.Popup
                    aria-label="Explorer actions"
                    className="min-w-36 rounded-md border bg-popover p-1 text-popover-foreground shadow-md outline-none"
                  >
                    <Menu.Item
                      className={editorMenuItemStyle}
                      disabled={refreshing}
                      onClick={refresh}
                    >
                      <span className="flex items-center gap-2">
                        <RefreshCw aria-hidden="true" className="size-4" />
                        Refresh Files
                      </span>
                    </Menu.Item>
                    <Menu.Separator className="my-1 h-px bg-border" />
                    <Menu.CheckboxItem
                      className={editorMenuItemStyle}
                      checked={respectGitignore}
                      onCheckedChange={setRespectGitignore}
                      closeOnClick
                    >
                      Respect .gitignore
                      <Menu.CheckboxItemIndicator>
                        <Check aria-hidden="true" className="size-4" />
                      </Menu.CheckboxItemIndicator>
                    </Menu.CheckboxItem>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </div>
        )}
      </div>
      {filterOpen && (
        <div className="relative mt-1 mb-2">
          <Input
            ref={filterInput}
            type="search"
            autoComplete="off"
            aria-label="Filter files"
            placeholder="Filter files…"
            aria-busy={filtered.pending}
            className="h-7 pr-14 text-sm [&::-webkit-search-cancel-button]:appearance-none"
            maxLength={512}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.key !== "Escape")
                return;
              event.preventDefault();
              closeFilter();
            }}
          />
          {query && (
            <div className="absolute inset-y-0 right-1 flex items-center gap-1">
              {filtered.pending && (
                <span
                  role="status"
                  aria-label="Searching files"
                  className="text-muted-foreground"
                >
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-3.5 motion-safe:animate-spin"
                  />
                </span>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Clear file filter"
                onClick={() => {
                  setQuery("");
                  filterInput.current?.focus();
                }}
              >
                <X aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>
      )}
      {workspace ? (
        <>
          <div hidden={filtered.showFiltered}>
            <FolderTree
              key={listingVersion}
              entries={entries}
              list={workspace.list}
              gitIgnore={gitIgnore}
              selected={selected}
              open={open}
            />
          </div>
          {filterOpen && (
            <>
              {filtered.entries.length > 0 && (
                <FolderTree
                  key={filtered.displayedQuery}
                  entries={filtered.entries}
                  highlights={filtered.highlights}
                  list={workspace.list}
                  gitIgnore={gitIgnore}
                  selected={selected}
                  open={open}
                />
              )}
              {filtered.status && (
                <p
                  role="status"
                  className="px-2 py-1 text-xs text-muted-foreground"
                >
                  {filtered.status}
                </p>
              )}
            </>
          )}
        </>
      ) : (
        <p>No folder open</p>
      )}
    </aside>
  );
}
