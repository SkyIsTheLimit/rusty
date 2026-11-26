import { useEffect, useState } from "react";
import { createGitIgnore } from "../utils/git-ignore";
import type { RecentEntry } from "../utils/recent-workspace";

export type RecentLabel = { path: string; ignored: boolean };
const emptyLabels: ReadonlyMap<string, RecentLabel> = new Map();

export function useRecentLabels(
  recent: RecentEntry[],
  respectGitignore: boolean,
  refreshRequest: number,
  root?: FileSystemDirectoryHandle,
) {
  const [result, setResult] = useState<{
    root?: FileSystemDirectoryHandle;
    recent: RecentEntry[];
    respectGitignore: boolean;
    labels: Map<string, RecentLabel>;
  }>();

  useEffect(() => {
    let cancelled = false;
    const folders = root
      ? [root]
      : recent.flatMap(({ handle }) =>
          handle.kind === "directory" ? [handle] : [],
        );
    const candidates = folders.map((folder) => ({
      folder,
      ignored: respectGitignore ? createGitIgnore(folder) : undefined,
    }));

    async function labelFor(
      entry: RecentEntry,
    ): Promise<[string, RecentLabel] | undefined> {
      if (root && entry.handle.kind !== "file") return;
      const matches = await Promise.all(
        candidates.map(async (candidate) => ({
          ...candidate,
          path: await candidate.folder.resolve(entry.handle).catch(() => null),
        })),
      );
      const match = matches
        .filter(({ path }) => path?.length)
        .sort((a, b) => (b.path?.length ?? 0) - (a.path?.length ?? 0))[0];
      if (!match?.path?.length) {
        return root
          ? undefined
          : [entry.id, { path: entry.handle.name, ignored: false }];
      }
      const path = match.path.join("/");
      const ignored = await match
        .ignored?.(path, entry.handle.kind === "directory")
        .catch(() => false);
      return [entry.id, { path, ignored: ignored ?? false }];
    }

    void Promise.all(recent.map(labelFor)).then((labels) => {
      if (!cancelled)
        setResult({
          root,
          recent,
          respectGitignore,
          labels: new Map(labels.filter((entry) => entry !== undefined)),
        });
    });
    return () => {
      cancelled = true;
    };
  }, [root, recent, respectGitignore, refreshRequest]);

  return result?.root === root &&
    result?.recent === recent &&
    result.respectGitignore === respectGitignore
    ? result.labels
    : emptyLabels;
}
