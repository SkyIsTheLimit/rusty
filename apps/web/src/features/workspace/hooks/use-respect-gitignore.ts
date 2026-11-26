import { useEffect, useState } from "react";

const key = "rusty.respectGitignore";

export function useRespectGitignore() {
  const [respectGitignore, setRespectGitignore] = useState(() => {
    try {
      return localStorage.getItem(key) !== "false";
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, String(respectGitignore));
    } catch {
      // The preference still applies for the current session.
    }
  }, [respectGitignore]);

  return { respectGitignore, setRespectGitignore };
}
