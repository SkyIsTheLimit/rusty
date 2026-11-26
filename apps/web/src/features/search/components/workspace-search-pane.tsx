import { X } from "lucide-react";
import type { SearchHit } from "@rusty/core";
import { Button } from "@/components/ui/button";
import {
  useSearchSession,
  type WorkspaceSearch,
} from "../hooks/use-search-session";
import { useSearchInputFocus } from "../hooks/use-search-input-focus";
import { SearchFeedback } from "./search-feedback";
import { SearchInput } from "./search-input";
import { SearchMemoryWait } from "./search-memory-wait";

type WorkspaceSearchPaneProps = Omit<WorkspaceSearch, "mode"> & {
  focusRequest: number;
  close: () => void;
  open: (hit: SearchHit) => void;
};

export function WorkspaceSearchPane({
  workspace,
  documents,
  scheduler,
  focusRequest,
  close,
  open,
}: WorkspaceSearchPaneProps) {
  const session = useSearchSession({
    mode: "content",
    workspace,
    documents,
    scheduler,
  });
  const input = useSearchInputFocus(focusRequest);
  const { query, state } = session;

  return (
    <aside
      aria-label="Workspace Search"
      className="flex min-h-0 min-w-0 flex-col gap-3 overflow-auto border-l p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2>Workspace Search</h2>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Close workspace search"
          onClick={close}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      {state.phase === "queued" ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 break-all">{query}</p>
          </div>
          <SearchMemoryWait
            scheduler={scheduler}
            needed={state.needed}
            cancel={session.cancel}
          />
        </>
      ) : (
        <>
          <div className="flex items-center gap-1">
            <SearchInput
              ref={input}
              label="Workspace Search"
              placeholder="Search text"
              query={query}
              change={session.change}
              onKeyDown={(event) => {
                if (!event.nativeEvent.isComposing && event.key === "Escape")
                  close();
              }}
            />
          </div>
          <SearchFeedback session={session} scheduler={scheduler} />
          <ul
            aria-label="Search results"
            className="min-h-0 flex-1 overflow-auto"
          >
            {state.hits.map((hit) => (
              <li key={JSON.stringify([hit.entry.path, hit.from])}>
                <Button variant="ghost" size="sm" onClick={() => open(hit)}>
                  <span className="truncate">
                    {hit.entry.path}
                    {hit.line !== undefined && ":" + hit.line}
                  </span>
                </Button>
                {hit.detail && (
                  <p className="truncate px-2 text-xs text-muted-foreground">
                    {hit.detail}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </aside>
  );
}
