import { useEffect, useRef, useState } from "react";
import type { Workspace } from "@rusty/core";

export function useWorkspace() {
  const [workspace, setWorkspace] = useState<Workspace & { id: number }>();
  const nextId = useRef(0);
  useEffect(() => () => workspace?.dispose(), [workspace]);

  function replace(next?: Workspace) {
    setWorkspace(next ? { ...next, id: ++nextId.current } : undefined);
  }

  return { workspace, replace };
}
