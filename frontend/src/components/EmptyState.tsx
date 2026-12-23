import type { Icon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { muted } from "./ui";

interface Props {
  Icon: Icon;
  title: string;
  text: string;
  /** The height to be centred in, when the parent doesn't set one. */
  className?: string;
  /** What to do next, usually a link. */
  children?: ReactNode;
}

/** Fills the middle of a page or panel that has nothing to show. */
export function EmptyState({ Icon, title, text, className = "", children }: Props) {
  return (
    <div
      className={`grid flex-1 animate-rise place-content-center justify-items-center gap-2 p-6 text-center ${className}`}
    >
      <span className="mb-3 grid size-24 place-items-center rounded-full bg-brand-soft text-brand">
        <Icon size={48} weight="light" aria-hidden />
      </span>
      <h2 className="text-xl">{title}</h2>
      <p className={`${muted} max-w-xs text-balance`}>{text}</p>
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}
