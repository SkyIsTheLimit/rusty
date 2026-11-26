import { errorMessage } from "@rusty/core";
import { toast } from "sonner";

export function notifyError(error: unknown, fallback: string) {
  const message = errorMessage(error, fallback);
  toast.error(message, { id: message });
}
