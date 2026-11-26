import type { KeyboardEventHandler, Ref } from "react";
import { Input } from "@/components/ui/input";

export function SearchInput({
  ref,
  label,
  placeholder,
  query,
  change,
  onKeyDown,
}: {
  ref: Ref<HTMLInputElement>;
  label: string;
  placeholder: string;
  query: string;
  change: (value: string) => void;
  onKeyDown: KeyboardEventHandler<HTMLInputElement>;
}) {
  return (
    <Input
      ref={ref}
      type="search"
      aria-label={label}
      value={query}
      maxLength={512}
      placeholder={placeholder}
      onChange={(event) => change(event.target.value)}
      onKeyDown={onKeyDown}
    />
  );
}
