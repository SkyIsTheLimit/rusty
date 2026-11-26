import { Switch } from "@base-ui/react/switch";

export function MarkdownSwitch({
  rendered,
  setRendered,
}: {
  rendered: boolean;
  setRendered: (next: boolean) => void;
}) {
  return (
    <div
      data-slot="markdown-preview-control"
      className="absolute top-2 right-2 z-20 flex h-8 items-center rounded-lg border bg-popover px-2.5 text-popover-foreground shadow-sm"
    >
      <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
        Show Rendered
        <Switch.Root
          aria-label="Show Rendered"
          checked={rendered}
          onCheckedChange={setRendered}
          className="inline-flex h-5 w-9 shrink-0 items-center rounded-full border bg-input px-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring data-checked:border-primary data-checked:bg-primary"
        >
          <Switch.Thumb className="size-3.5 rounded-full bg-background shadow-sm transition-transform data-checked:translate-x-4 data-checked:bg-primary-foreground" />
        </Switch.Root>
      </label>
    </div>
  );
}
