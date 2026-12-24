import { CheckIcon } from "@phosphor-icons/react";
import { formatTime, isFinal, STATUS_LABELS } from "../../format";
import type { Order, Status } from "../../types";
import { muted } from "../ui";

const STEPS: Status[] = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];

/** Every step of the order, with the time of those already reached. */
export function Timeline({ order }: { order: Order }) {
  const times = new Map(order.events.map((event) => [event.status, event.at]));
  const steps = order.status === "CANCELLED" ? order.events.map((event) => event.status) : STEPS;
  return (
    <ol>
      {steps.map((status) => {
        const at = times.get(status);
        const isCurrent = status === order.status;
        return (
          <li key={status} className="group flex gap-4" aria-current={isCurrent ? "step" : undefined}>
            <span className="flex flex-col items-center" aria-hidden>
              <span
                className={`relative grid size-6 place-items-center rounded-full border-2 transition-colors duration-500 ${at ? "border-brand bg-brand text-on-brand" : "border-line"}`}
              >
                {isCurrent && !isFinal(status) && (
                  <span className="absolute inset-0 animate-ping rounded-full bg-brand/40 [animation-duration:2s]" />
                )}
                {at && <CheckIcon size={12} weight="bold" />}
              </span>
              <span className={`min-h-6 w-0.5 flex-1 group-last:hidden ${at && !isCurrent ? "bg-brand" : "bg-line"}`} />
            </span>
            <span className={`flex flex-1 justify-between gap-3 pb-6 group-last:pb-0 ${at ? "" : "text-muted"}`}>
              <span className={isCurrent ? "font-semibold" : ""}>{STATUS_LABELS[status]}</span>
              {at && (
                <time dateTime={at} className={`${muted} whitespace-nowrap`}>
                  {formatTime(at)}
                </time>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
