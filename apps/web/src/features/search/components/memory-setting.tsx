import { useState, useSyncExternalStore } from "react";
import type { SearchScheduler } from "@rusty/core";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
const MB = 1_000_000;
export function MemorySetting({
  scheduler,
  onSave,
  onCancel,
}: {
  scheduler: SearchScheduler;
  onSave?: () => void;
  onCancel?: () => void;
}) {
  const { budget } = useSyncExternalStore(
    scheduler.subscribe,
    scheduler.snapshot,
  );
  const [value, setValue] = useState(String(budget / MB));
  return (
    <form
      className={onSave ? "space-y-4" : "flex flex-wrap items-end gap-2"}
      onSubmit={(e) => {
        e.preventDefault();
        scheduler.setBudget(Number(value));
        try {
          localStorage.setItem("rusty.searchMemoryMB", value);
        } catch {
          /* setting remains active for this tab */
        }
        onSave?.();
      }}
    >
      <label className="grid gap-1 text-sm">
        {onSave ? "Max memory consumption (MB)" : "Search memory budget (MB)"}
        <Input
          required
          type="number"
          min={1}
          max={Math.floor(Number.MAX_SAFE_INTEGER / MB)}
          step={1}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" size="sm" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="sm">
          {onSave ? "Save" : "Apply"}
        </Button>
      </div>
    </form>
  );
}
