import { CaretRightIcon, WrenchIcon } from "@phosphor-icons/react";
import type { ToolCall } from "../../types";

/** What Genie looked up for a reply. Each lookup opens to show what came back. */
export function ToolCalls({ calls }: { calls: ToolCall[] }) {
  if (calls.length === 0) return null;
  return (
    <ul className="ms-13 grid max-w-2xl gap-1.5" aria-label="Tools used">
      {calls.map((call, index) => (
        <li key={index} className="min-w-0 animate-rise">
          <details className="group rounded-xl border border-line bg-surface text-sm">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-3 py-2 hover:bg-sunken [&::-webkit-details-marker]:hidden">
              <WrenchIcon className="shrink-0 text-brand" aria-hidden />
              <code className="shrink-0 font-medium">{call.name}</code>
              <span className="min-w-0 flex-1 truncate text-muted group-open:whitespace-normal">
                {describe(call.arguments)}
              </span>
              <CaretRightIcon size={14} className="shrink-0 text-muted group-open:rotate-90" aria-hidden />
            </summary>
            <pre className="max-h-64 overflow-y-auto border-t border-line p-3 text-xs wrap-anywhere whitespace-pre-wrap text-muted">
              {call.result}
            </pre>
          </details>
        </li>
      ))}
    </ul>
  );
}

/** {"max_price": 300, "names": ["Dosa", "Idli"]} reads as "max_price: 300 · names: Dosa, Idli". */
const describe = (args: ToolCall["arguments"]) =>
  Object.entries(args)
    .map(([name, value]) => `${name}: ${Array.isArray(value) ? value.join(", ") : String(value)}`)
    .join(" · ");
