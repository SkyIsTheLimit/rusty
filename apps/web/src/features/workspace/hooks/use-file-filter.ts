import { useEffect, useMemo, useRef, useState } from "react";
import {
  type Workspace,
  type SearchScheduler,
  type SearchState,
} from "@rusty/core";
import { filteredTree } from "../utils/filtered-tree";
import { pathHighlights } from "../utils/path-highlights";

type Result = { query: string; state: SearchState };
const CACHE_LIMIT = 12;

export type FileFilterScheduler = Pick<SearchScheduler, "start">;

export function useFileFilter(
  workspace: Workspace | undefined,
  scheduler: FileFilterScheduler,
  input: string,
  version: number,
) {
  const query = input.trim().toLowerCase();
  const cache = useRef({ version, entries: new Map<string, Result>() });
  const [shown, setShown] = useState<Result>();
  const [failure, setFailure] = useState<{ query: string; message: string }>();
  const cached =
    cache.current.version === version
      ? cache.current.entries.get(query)
      : undefined;

  useEffect(() => {
    if (cache.current.version !== version)
      cache.current = { version, entries: new Map() };
    setFailure(undefined);
    if (!workspace || !query) {
      setShown(undefined);
      return;
    }
    if (cached) {
      setShown(cached);
      return;
    }

    let stop: (() => void) | undefined;
    const timer = setTimeout(() => {
      stop = scheduler.start(
        "explorer-files",
        { mode: "files", query, root: workspace.root },
        () => null,
        (state) => {
          if (state.phase === "error") {
            setFailure({
              query,
              message: state.error || "Could not filter files.",
            });
          } else if (state.phase === "done") {
            const result = { query, state };
            const entries = cache.current.entries;
            entries.set(query, result);
            if (entries.size > CACHE_LIMIT) {
              const oldest = entries.keys().next().value;
              if (oldest !== undefined) entries.delete(oldest);
            }
            setShown(result);
          }
        },
      );
    }, 100);
    return () => {
      clearTimeout(timer);
      stop?.();
    };
  }, [workspace, scheduler, query, version, cached]);

  const error = failure?.query === query ? failure.message : undefined;
  const pending = Boolean(query && !cached && !error);
  const display =
    query && (cached || shown?.state.hits.length)
      ? (cached ?? shown)
      : undefined;
  const { entries, highlights } = useMemo(() => {
    const hits = display?.state.hits ?? [];
    return {
      entries: filteredTree(hits),
      highlights: pathHighlights(hits, display?.query ?? ""),
    };
  }, [display]);
  const result = cached?.state;
  const status =
    error ??
    (result && !result.total
      ? "No matching files"
      : result && result.total > result.hits.length
        ? `Showing ${result.hits.length} of ${result.total} matches`
        : undefined);
  return {
    pending,
    showFiltered: Boolean(display),
    displayedQuery: display?.query,
    status,
    entries,
    highlights,
  };
}
