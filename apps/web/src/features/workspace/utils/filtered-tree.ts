import type { SearchHit } from "@rusty/core";
import type { FileEntry } from "@rusty/core";

export type FilterBranch = {
  kind: "branch";
  name: string;
  path: string;
  children: (FilterBranch | FileEntry)[];
};

export function filteredTree(hits: SearchHit[]) {
  const roots: (FilterBranch | FileEntry)[] = [];
  const branches = new Map<string, FilterBranch>();
  for (const { entry } of hits) {
    let siblings = roots;
    let path = "";
    for (const name of entry.path.split("/").slice(0, -1)) {
      path = path ? path + "/" + name : name;
      let branch = branches.get(path);
      if (!branch) {
        branch = { kind: "branch", name, path, children: [] };
        siblings.push(branch);
        branches.set(path, branch);
      }
      siblings = branch.children;
    }
    siblings.push(entry);
  }
  return roots;
}
