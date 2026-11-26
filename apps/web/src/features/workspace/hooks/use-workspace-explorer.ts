import { notifyError } from "@/lib/notify-error";
import type { Workspace } from "@rusty/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { createGitIgnore } from "../utils/git-ignore";
import { useFileFilter, type FileFilterScheduler } from "./use-file-filter";

export function useWorkspaceExplorer(
  workspace: Workspace | undefined,
  scheduler: FileFilterScheduler,
  refreshRequest: number,
  respectGitignore: boolean,
) {
  const [entries, setEntries] = useState(() => workspace?.entries ?? []);
  const [listingVersion, setListingVersion] = useState(0);
  const gitIgnore = useMemo(
    () =>
      respectGitignore && workspace
        ? createGitIgnore(workspace.root)
        : undefined,
    [respectGitignore, workspace, listingVersion],
  );
  const [refreshing, setRefreshing] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [query, setQuery] = useState("");
  const filtered = useFileFilter(
    workspace,
    scheduler,
    filterOpen ? query : "",
    listingVersion,
  );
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

  return {
    entries,
    filtered,
    query,
    setQuery,
    filterOpen,
    setFilterOpen,
    refreshing,
    listingVersion,
    gitIgnore,
  };
}
