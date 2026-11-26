import type { SearchScheduler, SearchState } from "@rusty/core";
import { Button } from "@/components/ui/button";
import type { SearchSession } from "../hooks/use-search-session";
import { MemorySetting } from "./memory-setting";

function statusText(state: SearchState) {
  if (state.phase !== "done") return "Searching…";
  const parts = [state.total + (state.total === 1 ? " match" : " matches")];
  if (state.total > state.hits.length)
    parts.push("showing first " + state.hits.length);
  if (state.skipped) parts.push(state.skipped + " skipped");
  return parts.join(" · ");
}

export function SearchFeedback({
  session: { query, state, cancelled, cancel, retry },
  scheduler,
}: {
  session: SearchSession;
  scheduler: SearchScheduler;
}) {
  return (
    <>
      {query && state.phase !== "error" && (
        <p role="status" className="text-sm text-muted-foreground">
          {cancelled ? "Search cancelled" : statusText(state)}
        </p>
      )}
      {state.phase === "error" && <MemorySetting scheduler={scheduler} />}
      {(cancelled || state.phase === "error") && (
        <Button variant="outline" size="sm" onClick={retry}>
          Search again
        </Button>
      )}
      {state.phase === "running" && (
        <Button variant="ghost" size="sm" onClick={cancel}>
          Cancel search
        </Button>
      )}
    </>
  );
}
