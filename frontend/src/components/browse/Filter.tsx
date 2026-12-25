import { CaretDownIcon } from "@phosphor-icons/react";

interface FilterProps {
  label: string;
  value: string | null;
  any?: string;
  onChange: (value: string) => void;
  /** The value and the text of each choice. */
  children: string[][];
}

/** One dropdown, highlighted while it narrows the results. */
export function Filter({ label, value, any = "Any", onChange, children }: FilterProps) {
  return (
    <label
      className={`relative flex h-11 items-center rounded-lg border ps-3 text-sm max-sm:last:even:col-span-2 ${value ? "border-brand bg-brand-soft" : "border-line bg-surface hover:bg-sunken"}`}
    >
      <span className="text-muted">{label}</span>
      <select
        value={value ?? ""}
        className="h-full min-w-0 flex-1 field-sizing-content appearance-none rounded-lg bg-transparent ps-2 pe-8 font-medium"
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{any}</option>
        {children.map(([option, text]) => (
          <option key={option} value={option} className="bg-surface">
            {text}
          </option>
        ))}
      </select>
      <CaretDownIcon size={14} className="pointer-events-none absolute end-3 text-muted" aria-hidden />
    </label>
  );
}
