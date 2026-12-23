import type { ReactNode } from "react";
import type { Loaded } from "../useLoad";
import { Loader } from "./Loader";
import { alert, button } from "./ui";

interface Props<T> {
  of: Loaded<T>;
  label: string;
  children: (data: T) => ReactNode;
}

/** Shows the loader, an error with a retry, or the data (dimmed while newer data loads). */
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
      <div className="grid min-h-80 place-content-center" data-loading>
        <Loader label={label} />
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-6 transition-opacity aria-busy:opacity-50" aria-busy={of.loading}>
      {children(of.data)}
    </div>
  );
}
