import { errorMessage } from "@rusty/core";
import { toast } from "sonner";

export type ErrorAction = { label: string; onClick: () => void };

export function notifyError(
  error: unknown,
  fallback: string,
  action?: ErrorAction,
) {
  const message = errorMessage(error, fallback);
  toast.error(message, { id: message, action });
}
