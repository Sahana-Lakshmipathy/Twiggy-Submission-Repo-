import { CaretDownIcon, CheckIcon } from "@phosphor-icons/react";
import { formatPrice } from "../../format";
import type { ToolCall } from "../../types";

/** The tools Genie used, as a timeline that leads into its reply. A step opens to the tool's name and filters. */
export function ToolCalls({ calls }: { calls: ToolCall[] }) {
  if (calls.length === 0) return null;
  return (
    <ol aria-label="Tools used">
      {calls.map((call, index) => (
        <Step key={index} call={call} />
      ))}
    </ol>
  );
}

/** The tick and the line are centred on Genie's avatar in the bubble below. */
function Step({ call: { name, label, arguments: filters, summary } }: { call: ToolCall }) {
  const asked = Object.entries(filters).map(([key, value]) => `${key}: ${readable(key, value)}`);
  return (
    <li className="group/step relative animate-rise ps-13 text-sm">
      <span
        className="absolute start-5 top-7.5 -bottom-2.5 w-px -translate-x-1/2 bg-line group-last/step:-bottom-5"
        aria-hidden
      />
      <span className="absolute start-2.5 top-2.5 grid size-5 place-items-center rounded-full border border-brand text-brand">
        <CheckIcon size={11} weight="bold" aria-hidden />
      </span>
      <details className="group">
        <summary className="flex min-h-10 w-fit max-w-full cursor-pointer list-none items-center gap-2 rounded-lg text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
          <span className="font-medium text-ink">{label}</span>
          <span className="min-w-0">{summary}</span>
          <CaretDownIcon size={12} className="shrink-0 group-open:rotate-180" aria-hidden />
        </summary>
        <p className="pb-2 text-xs/5 wrap-anywhere text-muted">
          <code>{name}</code>
          {asked.length > 0 && <span className="block">{asked.join(" · ")}</span>}
        </p>
      </details>
    </li>
  );
}

function readable(key: string, value: unknown) {
  if (key === "max_price") return formatPrice(Number(value));
  return Array.isArray(value) ? value.join(", ") : String(value);
}
