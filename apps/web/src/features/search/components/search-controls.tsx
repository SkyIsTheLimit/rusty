import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { SearchHit, SearchState } from "@rusty/core";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { MemorySetting } from "./memory-setting";
import { SearchMemoryWait } from "./search-memory-wait";
import {
  useSearchSession,
  type SearchProps,
} from "../hooks/use-search-session";

export type PanelProps = SearchProps & {
  focusRequest: number;
  close: () => void;
  open: (hit: SearchHit, focusEditor?: boolean) => void;
  visible?: boolean;
};
function statusText(state: SearchState, files: boolean) {
  if (state.phase !== "done") return "Searching…";
  const noun = files ? ["file", "files"] : ["match", "matches"];
  const parts = [state.total + " " + noun[Number(state.total !== 1)]];
  if (state.total > state.hits.length)
    parts.push("showing first " + state.hits.length);
  if (state.skipped) parts.push(state.skipped + " skipped");
  return parts.join(" · ");
}
export function SearchControls(props: PanelProps) {
  const {
    mode,
    file,
    focusRequest,
    close,
    open,
    scheduler,
    visible = true,
  } = props;
  const local = mode === "local";
  const title = local
    ? "Find in " + file?.entry.name
    : mode === "files"
      ? "Find file"
      : "Workspace Search";
  const session = useSearchSession(props);
  const { query, state } = session;
  const input = useRef<HTMLInputElement>(null);
  const [position, setPosition] = useState(-1);
  useEffect(() => {
    if (visible) input.current?.focus();
  }, [focusRequest, visible]);
  function jump(step: number, focusEditor = true) {
    if (!state.hits.length) return;
    const current = position === -1 && step < 0 ? 0 : position;
    const index = (current + step + state.hits.length) % state.hits.length;
    open(state.hits[index], focusEditor);
    setPosition(index);
  }
  const closeButton = (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={local ? "Close Find" : "Close workspace search"}
      onClick={close}
    >
      <X aria-hidden="true" />
    </Button>
  );
  return (
    <>
      {!local && (
        <div className="flex items-center justify-between gap-2">
          <h2>{title}</h2>
          {closeButton}
        </div>
      )}
      {state.phase === "queued" ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 break-all">{query}</p>
            {local && closeButton}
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
            <Input
              ref={input}
              type="search"
              aria-label={title}
              value={query}
              maxLength={512}
              placeholder={
                local
                  ? "Find"
                  : mode === "files"
                    ? "Filter by path"
                    : "Search text"
              }
              onChange={(e) => {
                setPosition(-1);
                session.change(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (!local && e.key === "Escape") close();
                else if (local && e.key === "Enter") {
                  e.preventDefault();
                  jump(e.shiftKey ? -1 : 1, false);
                }
              }}
            />
            {local && closeButton}
          </div>
          {query && state.phase !== "error" && (
            <p role="status" className="text-sm text-muted-foreground">
              {session.cancelled
                ? "Search cancelled"
                : statusText(state, mode === "files")}
            </p>
          )}
          {state.phase === "error" && <MemorySetting scheduler={scheduler} />}
          {(session.cancelled || state.phase === "error") && (
            <Button variant="outline" size="sm" onClick={session.retry}>
              Search again
            </Button>
          )}
          {state.phase === "running" && (
            <Button variant="ghost" size="sm" onClick={session.cancel}>
              Cancel search
            </Button>
          )}
          {local && state.hits.length > 0 && (
            <div className="flex gap-1">
              <Button size="sm" variant="outline" onClick={() => jump(-1)}>
                Previous
              </Button>
              <Button size="sm" variant="outline" onClick={() => jump(1)}>
                Next
              </Button>
            </div>
          )}
          {!local && (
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
          )}
        </>
      )}
    </>
  );
}
