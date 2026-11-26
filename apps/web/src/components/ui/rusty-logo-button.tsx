import { Popover } from "@base-ui/react/popover";
import { Button } from "@/components/ui/button";

export function RustyLogoButton({ theme }: { theme: "light" | "dark" }) {
  return (
    <Popover.Root>
      <Popover.Trigger
        render={<Button type="button" variant="ghost" size="icon-sm" />}
        aria-label="About Rusty"
        title="About Rusty"
      >
        <img
          src="/app-logo.svg"
          alt=""
          className="size-5"
          style={{ colorScheme: theme }}
        />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="start" sideOffset={4} className="z-50">
          <Popover.Popup className="max-w-64 rounded-md border bg-popover p-3 text-sm text-popover-foreground shadow-md">
            <Popover.Title className="font-semibold">Rusty</Popover.Title>
            <Popover.Description className="text-muted-foreground">
              A local file editor powered by Rust. Your files stay on this
              device.
            </Popover.Description>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
