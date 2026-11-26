import { useEffect, useState } from "react";

const storageKey = "rusty.wordWrap";

export function useWordWrap() {
  const [wordWrap, setWordWrap] = useState(() => {
    try {
      return localStorage.getItem(storageKey) !== "false";
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, String(wordWrap));
    } catch {
      // The preference still applies for the current session.
    }
  }, [wordWrap]);

  return { wordWrap, setWordWrap };
}
