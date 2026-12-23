import { useState } from "react";

type Theme = "light" | "dark";
const STORAGE_KEY = "twiggy.theme"; // index.html reads it too, before the first paint

/** The page's color-scheme is the single source of truth; every colour in styles.css follows it. */
export function useTheme() {
  const root = document.documentElement;
  const [theme, setTheme] = useState<Theme>(root.style.colorScheme === "dark" ? "dark" : "light");
  const other: Theme = theme === "dark" ? "light" : "dark";

  function toggle() {
    root.style.colorScheme = other;
    localStorage.setItem(STORAGE_KEY, other);
    setTheme(other);
  }
  return { theme, other, toggle };
}
