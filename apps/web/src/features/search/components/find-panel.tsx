import { X } from "lucide-react";
import { useState } from "react";
import type { SearchHit } from "@rusty/core";
import { Button } from "@/components/ui/button";
import {
  useSearchSession,
  type LocalSearch,
} from "../hooks/use-search-session";
import { useSearchInputFocus } from "../hooks/use-search-input-focus";
import { SearchFeedback } from "./search-feedback";
import { SearchInput } from "./search-input";
import { SearchMemoryWait } from "./search-memory-wait";

type FindPanelProps = Omit<LocalSearch, "mode"> & {
  focusRequest: number;
  visible: boolean;
  close: () => void;
  open: (hit: SearchHit, focusEditor?: boolean) => void;
};

export function FindPanel({
  file,
  scheduler,
  focusRequest,
  visible,
  close,
  open,
}: FindPanelProps) {
  const title = "Find in " + file.entry.name;
  const session = useSearchSession({ mode: "local", file, scheduler });
  const input = useSearchInputFocus(focusRequest, visible);
  const [position, setPosition] = useState(-1);
  const { query, state } = session;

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
      aria-label="Close Find"
      onClick={close}
    >
      <X aria-hidden="true" />
    </Button>
  );

  return (
    <section
      hidden={!visible}
      aria-label={title}
      className="absolute top-[var(--find-top,0.5rem)] right-2 z-20 grid w-80 max-w-[calc(100%-1rem)] max-h-[calc(100%-var(--find-top,0.5rem)-0.5rem)] gap-2 overflow-auto rounded-lg border bg-popover p-2 text-popover-foreground shadow-md"
    >
      {state.phase === "queued" ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 break-all">{query}</p>
            {closeButton}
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
              label={title}
              placeholder="Find"
              query={query}
              change={(value) => {
                setPosition(-1);
                session.change(value);
              }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing || event.key !== "Enter")
                  return;
                event.preventDefault();
                jump(event.shiftKey ? -1 : 1, false);
              }}
            />
            {closeButton}
          </div>
          <SearchFeedback session={session} scheduler={scheduler} />
          {state.hits.length > 0 && (
            <div className="flex gap-1">
              <Button size="sm" variant="outline" onClick={() => jump(-1)}>
                Previous
              </Button>
              <Button size="sm" variant="outline" onClick={() => jump(1)}>
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
