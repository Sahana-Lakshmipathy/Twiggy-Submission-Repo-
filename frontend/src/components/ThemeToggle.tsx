import { MoonIcon, SunIcon } from "@phosphor-icons/react";
import { useTheme } from "../theme";
import { button } from "./ui";

export function ThemeToggle() {
  const { theme, other, toggle } = useTheme();
  const label = `Switch to ${other} theme`;
  return (
    <button type="button" className={button.icon} aria-label={label} title={label} onClick={toggle}>
      {theme === "dark" ? <SunIcon aria-hidden /> : <MoonIcon aria-hidden />}
    </button>
  );
}
