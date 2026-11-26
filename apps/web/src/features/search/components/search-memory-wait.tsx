import { useState, useSyncExternalStore } from "react";
import type { SearchScheduler } from "@rusty/core";
import { Button } from "@/components/ui/button";
import { MemorySetting } from "./memory-setting";
import { Progress, ProgressLabel } from "@/components/ui/progress";
const MB = 1_000_000;
export function SearchMemoryWait({
  scheduler,
  needed,
  cancel,
}: {
  scheduler: SearchScheduler;
  needed: number;
  cancel: () => void;
}) {
  const { budget, reserved } = useSyncExternalStore(
    scheduler.subscribe,
    scheduler.snapshot,
  );
  const [adjust, setAdjust] = useState(false);
  const mb = (bytes: number) =>
    (bytes / MB).toLocaleString(undefined, { maximumFractionDigits: 2 });
  return (
    <div className="grid gap-2">
      <p role="status">Waiting for some memory to free up</p>
      <Progress value={Math.min(reserved, budget)} max={budget}>
        <ProgressLabel>Search memory reserved</ProgressLabel>
        <span aria-live="polite">
          {mb(reserved)} MB of {mb(budget)} MB
        </span>
      </Progress>
      <p className="text-sm text-muted-foreground">
        This search needs {mb(needed)} MB. Another{" "}
        {mb(Math.max(0, reserved + needed - budget))} MB would let it start.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => setAdjust(!adjust)}>
          Adjust max memory
        </Button>
        <Button variant="ghost" size="sm" onClick={cancel}>
          Cancel search
        </Button>
      </div>
      {adjust && <MemorySetting scheduler={scheduler} />}
    </div>
  );
}
