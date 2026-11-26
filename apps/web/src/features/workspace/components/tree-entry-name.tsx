import { Fragment } from "react";
import type { HighlightRange } from "../utils/path-highlights";

export function TreeEntryName({
  name,
  path,
  ignored,
  ranges,
}: {
  name: string;
  path: string;
  ignored: boolean;
  ranges?: HighlightRange[];
}) {
  const hidden = path.split("/").some((segment) => segment.startsWith("."));
  const shade = ignored
    ? "text-foreground/25"
    : hidden
      ? "text-foreground/50"
      : "text-foreground/75";
  let offset = 0;
  return (
    <span className={`truncate ${shade}`}>
      {ranges?.map(({ start, end }) => {
        const before = name.slice(offset, start);
        offset = end;
        return (
          <Fragment key={start}>
            {before}
            <mark className="rounded-xs bg-(--search-highlight) text-(--search-highlight-foreground)">
              {name.slice(start, end)}
            </mark>
          </Fragment>
        );
      })}
      {name.slice(offset)}
    </span>
  );
}
