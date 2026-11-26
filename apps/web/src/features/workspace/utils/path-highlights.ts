import type { SearchHit } from "@rusty/core";

export type HighlightRange = { start: number; end: number };

function originalOffsets(path: string) {
  const offsets: number[] = [];
  let source = 0;
  for (const character of path) {
    for (let i = 0; i < character.toLowerCase().length; i++)
      offsets.push(source);
    source += character.length;
  }
  offsets.push(source);
  return offsets;
}

function pathMatches(path: string, query: string): HighlightRange[] {
  const lower = path.toLowerCase();
  const offsets =
    lower.length !== path.length ? originalOffsets(path) : undefined;
  const matches: HighlightRange[] = [];
  for (
    let index = lower.indexOf(query);
    index !== -1;
    index = lower.indexOf(query, index + query.length)
  ) {
    const end = index + query.length;
    const start = offsets?.[index] ?? index;
    let originalEnd = offsets?.[end] ?? end;
    // A match inside an expanded lowercase character still marks the whole glyph.
    if (offsets)
      for (let next = end; originalEnd <= offsets[end - 1]; next++)
        originalEnd = offsets[next + 1];
    matches.push({ start, end: originalEnd });
  }
  return matches;
}

export function pathHighlights(hits: SearchHit[], query: string) {
  const byEntry = new Map<string, HighlightRange[]>();
  if (!query) return byEntry;
  const lower = query.toLowerCase();
  for (const { entry } of hits) {
    const matches = pathMatches(entry.path, lower);
    let offset = 0;
    for (const segment of entry.path.split("/")) {
      const end = offset + segment.length;
      const path = entry.path.slice(0, end);
      const ranges = byEntry.get(path) ?? [];
      for (const match of matches) {
        const start = Math.max(match.start, offset) - offset;
        const stop = Math.min(match.end, end) - offset;
        if (
          start < stop &&
          !ranges.some((r) => r.start === start && r.end === stop)
        )
          ranges.push({ start, end: stop });
      }
      if (ranges.length) byEntry.set(path, ranges);
      offset = end + 1;
    }
  }
  for (const [path, ranges] of byEntry) {
    const merged: HighlightRange[] = [];
    for (const range of ranges.sort((a, b) => a.start - b.start)) {
      const previous = merged.at(-1);
      if (previous && range.start <= previous.end)
        previous.end = Math.max(previous.end, range.end);
      else merged.push(range);
    }
    byEntry.set(path, merged);
  }
  return byEntry;
}
