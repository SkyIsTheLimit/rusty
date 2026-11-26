import { useState } from "react";
import { SearchScheduler } from "@rusty/core";

export function useSearchScheduler() {
  const [scheduler] = useState(() => {
    const engine = new SearchScheduler();
    try {
      const value = localStorage.getItem("rusty.searchMemoryMB");
      if (value) engine.setBudget(Number(value));
    } catch {
      /* use default */
    }
    return engine;
  });
  return scheduler;
}
