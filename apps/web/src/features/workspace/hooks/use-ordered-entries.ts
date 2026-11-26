import { useEffect, useMemo, useState } from "react";
import type { GitIgnore } from "../utils/git-ignore";

type SortableEntry = { name: string; path: string; kind: string };

export function useOrderedEntries<Entry extends SortableEntry>(
  entries: Entry[],
  gitIgnore?: GitIgnore,
) {
  const [result, setResult] = useState<{
    entries: Entry[];
    gitIgnore: GitIgnore;
    ignored: Set<string>;
  }>();

  useEffect(() => {
    if (!gitIgnore) return;
    let cancelled = false;
    void Promise.all(
      entries.map(async (entry) =>
        (await gitIgnore(entry.path, entry.kind !== "file").catch(() => false))
          ? entry.path
          : undefined,
      ),
    ).then((paths) => {
      if (!cancelled)
        setResult({
          entries,
          gitIgnore,
          ignored: new Set(paths.filter((path) => path !== undefined)),
        });
    });
    return () => {
      cancelled = true;
    };
  }, [entries, gitIgnore]);

  const ignored =
    result?.gitIgnore === gitIgnore && result?.entries === entries
      ? result.ignored
      : undefined;
  return useMemo(() => {
    const group = (entry: Entry) =>
      entry.name.startsWith(".") ? 0 : ignored?.has(entry.path) ? 1 : 2;
    return [...entries]
      .sort(
        (a, b) =>
          Number(a.kind === "file") - Number(b.kind === "file") ||
          group(a) - group(b) ||
          a.name.localeCompare(b.name),
      )
      .map((entry) => ({ entry, ignored: ignored?.has(entry.path) ?? false }));
  }, [entries, ignored]);
}
