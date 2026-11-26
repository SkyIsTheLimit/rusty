import { useEffect, useRef } from "react";

export function useSearchInputFocus(focusRequest: number, visible = true) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (visible) input.current?.focus();
  }, [focusRequest, visible]);
  return input;
}
