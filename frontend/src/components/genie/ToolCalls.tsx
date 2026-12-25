import {
  CaretDownIcon,
  CheckIcon,
  CodeIcon,
  FunnelIcon,
  type Icon,
  StackIcon,
  WrenchIcon,
} from "@phosphor-icons/react";
import { formatPrice } from "../../format";
import type { ToolCall } from "../../types";

/** A card for each tool Genie used for a reply. It opens to the tool's name, filters and outcome. */
export function ToolCalls({ calls }: { calls: ToolCall[] }) {
  if (calls.length === 0) return null;
  return (
    <ul className="grid gap-2" aria-label="Tools used">
      {calls.map((call, index) => (
        <li key={index} className="min-w-0 animate-rise">
          <ToolCard call={call} />
        </li>
      ))}
    </ul>
  );
}

function ToolCard({ call: { name, label, arguments: filters, summary } }: { call: ToolCall }) {
  const asked = Object.entries(filters).map(([key, value]) => `${key}: ${readable(key, value)}`);
  return (
    <details className="group rounded-2xl bg-brand-soft open:pb-2">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-2 [&::-webkit-details-marker]:hidden">
        <WrenchIcon size={20} weight="fill" className="shrink-0 text-brand" aria-hidden />
        <span className="font-semibold">{label}</span>
        <span className="flex items-center gap-1.5 rounded-full bg-surface p-1 sm:px-2.5 text-xs font-medium text-brand">
          <CheckIcon size={14} weight="bold" aria-hidden />
          <span className="max-sm:sr-only">Completed</span>
        </span>
        <span className="ms-auto text-sm text-muted max-sm:sr-only">
          <span className="group-open:hidden">Show details</span>
          <span className="hidden group-open:inline">Hide details</span>
        </span>
        <CaretDownIcon size={16} className="shrink-0 text-muted group-open:rotate-180 max-sm:ms-auto" aria-hidden />
      </summary>
      <dl className="mx-2 divide-y divide-line rounded-xl bg-surface px-4 text-sm">
        <Row icon={CodeIcon} term="Tool" detail={name} />
        {asked.length > 0 && <Row icon={FunnelIcon} term="Filters" detail={asked.join(" · ")} />}
        <Row icon={StackIcon} term="Result" detail={summary} />
      </dl>
    </details>
  );
}

function Row({ icon: RowIcon, term, detail }: { icon: Icon; term: string; detail: string }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <RowIcon size={18} className="mt-px shrink-0 text-brand" aria-hidden />
      <dt className="w-16 shrink-0 font-medium sm:w-28">{term}</dt>
      <dd className="min-w-0 wrap-anywhere text-muted">{detail}</dd>
    </div>
  );
}

function readable(key: string, value: unknown) {
  if (key === "max_price") return formatPrice(Number(value));
  return Array.isArray(value) ? value.join(", ") : String(value);
}
