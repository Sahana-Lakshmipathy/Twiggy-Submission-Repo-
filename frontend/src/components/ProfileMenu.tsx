import { MoonIcon, ReceiptIcon, SignOutIcon, SunIcon, UserCircleIcon, UserIcon } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../auth";
import { useTheme } from "../theme";
import { button } from "./ui";

const row = "flex h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-sunken";

/** The profile icon in the corner of the header, and the menu it opens. */
export function ProfileMenu() {
  const { logout } = useAuth();
  const { theme, other, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);

  return (
    <div
      className="relative outline-none"
      tabIndex={-1} // a click anywhere inside keeps the focus here, in every browser
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && close()}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        close();
        opener.current?.focus();
      }}
    >
      <button
        ref={opener}
        type="button"
        className={button.icon}
        aria-label="Your account"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <UserCircleIcon size={28} aria-hidden />
      </button>
      {open && (
        <ul className="absolute end-0 top-full mt-2 w-56 animate-rise rounded-xl border border-line bg-surface p-1.5 shadow-lg">
          <li>
            <Link to="/profile" className={row} onClick={close}>
              <UserIcon aria-hidden /> Profile
            </Link>
          </li>
          <li>
            <Link to="/orders" className={row} onClick={close}>
              <ReceiptIcon aria-hidden /> Orders
            </Link>
          </li>
          <li>
            <button type="button" className={row} onClick={toggle}>
              {theme === "dark" ? <SunIcon aria-hidden /> : <MoonIcon aria-hidden />} Switch to {other} theme
            </button>
          </li>
          <li className="mt-1.5 border-t border-line pt-1.5">
            <button type="button" className={row} onClick={logout}>
              <SignOutIcon aria-hidden /> Log out
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
