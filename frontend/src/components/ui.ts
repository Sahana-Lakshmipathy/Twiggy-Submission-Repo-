/** Tailwind classes shared by more than one screen. */

const base =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg text-sm font-semibold transition enabled:active:scale-97 [a]:active:scale-97 disabled:opacity-50";

export const button = {
  primary: `${base} h-11 bg-brand px-5 text-on-brand enabled:hover:bg-brand/90 [a]:hover:bg-brand/90`,
  secondary: `${base} h-11 border border-line bg-surface px-5 enabled:hover:bg-sunken [a]:hover:bg-sunken`,
  small: `${base} h-10 border border-brand/40 px-3.5 text-brand enabled:hover:bg-brand-soft`,
  danger: `${base} h-11 px-5 border border-danger/40 text-danger enabled:hover:bg-danger-soft`,
  icon: `${base} size-11 text-muted enabled:hover:bg-sunken enabled:hover:text-ink`,
};

export const link = "font-medium text-brand underline underline-offset-4 hover:no-underline";
export const field = "h-11 w-full rounded-lg border border-field bg-surface px-3 font-normal placeholder:text-muted";
export const label = "grid gap-1.5 text-sm font-semibold";
export const panel = "rounded-xl border border-line bg-surface p-5 sm:p-6";
export const muted = "text-sm text-muted";
export const amount = "font-semibold whitespace-nowrap tabular-nums";
export const alert = "rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger";
export const cardGrid = "grid grid-cols-1 gap-x-5 gap-y-8 min-[30rem]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";
