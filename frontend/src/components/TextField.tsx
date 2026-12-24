import type { Icon } from "@phosphor-icons/react";
import { type ComponentProps, useId } from "react";
import { field, label as labelStyle } from "./ui";

export interface TextFieldProps extends ComponentProps<"input"> {
  label: string;
  Icon: Icon;
  hint?: string;
  /** Replaces the hint and marks the box as wrong. */
  error?: string;
}

/** A labelled box. The line under it is always there, so a message never moves the button being clicked. */
export function TextField({ label, Icon, hint, error, className = "", children, ...input }: TextFieldProps) {
  const id = useId();
  return (
    <div className={labelStyle}>
      <label htmlFor={id}>{label}</label>
      <div className="relative">
        <Icon size={20} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-muted" aria-hidden />
        <input
          {...input}
          id={id}
          className={`${field} ps-10 aria-invalid:border-danger aria-invalid:outline-danger ${className}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-note`}
        />
        {children}
      </div>
      <p id={`${id}-note`} className={`min-h-5 font-normal ${error ? "text-danger" : "text-muted"}`} aria-live="polite">
        {error ?? hint}
      </p>
    </div>
  );
}
