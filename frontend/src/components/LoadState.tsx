import type { ReactNode } from "react";
import type { Loaded } from "../useLoad";

interface Props<T> {
  of: Loaded<T>;
  label: string;
  children: (data: T) => ReactNode;
}

/** Shows a skeleton, an error with a retry, or the data (dimmed while newer data loads). */
export function LoadState<T>({ of, label, children }: Props<T>) {
  if (of.error && !of.loading) {
    return (
      <div className="problem" role="alert">
        <p>{of.error.message}</p>
        <button type="button" onClick={of.reload}>
          Try again
        </button>
      </div>
    );
  }
  if (of.data === undefined) {
    return (
      <div className="skeleton" role="status">
        <span className="visually-hidden">{label}</span>
        {Array.from({ length: 6 }, (_, i) => (
          <i key={i} />
        ))}
      </div>
    );
  }
  return (
    <div className="loaded" aria-busy={of.loading}>
      {children(of.data)}
    </div>
  );
}
