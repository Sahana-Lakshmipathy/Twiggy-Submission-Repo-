import type { ReactNode } from "react";
import type { Loaded } from "../useLoad";
import { alert, button, cardGrid } from "./ui";

interface Props<T> {
  of: Loaded<T>;
  label: string;
  children: (data: T) => ReactNode;
}

/** Shows a skeleton, an error with a retry, or the data (dimmed while newer data loads). */
export function LoadState<T>({ of, label, children }: Props<T>) {
  if (of.error && !of.loading) {
    return (
      <div className="grid justify-items-start gap-4" role="alert">
        <p className={alert}>{of.error.message}</p>
        <button type="button" className={button.secondary} onClick={of.reload}>
          Try again
        </button>
      </div>
    );
  }
  if (of.data === undefined) {
    return (
      <div className={cardGrid} role="status">
        <span className="sr-only">{label}</span>
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} className="h-72 animate-pulse rounded-xl bg-sunken" />
        ))}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-6 transition-opacity aria-busy:opacity-50" aria-busy={of.loading}>
      {children(of.data)}
    </div>
  );
}
