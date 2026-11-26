import { Dialog } from "@base-ui/react/dialog";
import type { SearchScheduler } from "@rusty/core";
import { MemorySetting } from "./memory-setting";

export function MemorySettingsDialog({
  open,
  onOpenChange,
  scheduler,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scheduler: SearchScheduler;
}) {
  const close = () => onOpenChange(false);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/45 dark:bg-background/75" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 space-y-3 rounded-lg border bg-card p-5 text-card-foreground shadow-lg">
          <Dialog.Title className="text-base font-semibold">
            Settings
          </Dialog.Title>
          <Dialog.Description className="text-sm text-muted-foreground">
            Limit memory used by active searches. This does not cap the whole
            tab.
          </Dialog.Description>
          <MemorySetting
            scheduler={scheduler}
            onSave={close}
            onCancel={close}
          />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
