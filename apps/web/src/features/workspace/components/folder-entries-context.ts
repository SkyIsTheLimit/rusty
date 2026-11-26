import type { WorkspaceEntry } from "@rusty/core";
import { createContext } from "react";
import type { FilterBranch } from "../utils/filtered-tree";

export type TreeEntry = WorkspaceEntry | FilterBranch;
export const FolderEntries = createContext<TreeEntry[] | undefined>(undefined);
