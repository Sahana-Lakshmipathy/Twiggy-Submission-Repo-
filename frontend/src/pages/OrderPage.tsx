import { ArrowLeftIcon, CheckIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { api } from "../api";
import { PageLoader } from "../components/Loader";
import { OrderLines, Total } from "../components/OrderLines";
import { alert, button, muted, panel } from "../components/ui";
import { canCancel, formatTime, isFinal, STATUS_LABELS } from "../format";
import { useOrderTracking } from "../tracking";
import type { Order, Status } from "../types";

const STEPS: Status[] = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];

export function OrderPage() {
  const { order, error, setOrder } = useOrderTracking(useParams().id!);
  const [cancelling, setCancelling] = useState(false);
  const [problem, setProblem] = useState<string>();

  if (!order) {
    return error ? (
      <p className={alert} role="alert">
        {error.message}{" "}
        <Link to="/orders" className="underline">
          See all orders
        </Link>
      </p>
    ) : (
      <PageLoader label="Loading your order" />
    );
  }

  async function cancel(id: string) {
    setCancelling(true);
    setProblem(undefined);
    try {
      setOrder(await api.cancelOrder(id));
    } catch (reason) {
      setProblem((reason as Error).message);
    }
    setCancelling(false);
  }

  return (
    <>
      <Link to="/orders" className={`${muted} flex items-center gap-2 justify-self-start hover:text-ink`}>
        <ArrowLeftIcon size={16} aria-hidden /> All orders
      </Link>
      <div className="grid gap-2">
        <h1 aria-live="polite">{STATUS_LABELS[order.status]}</h1>
        <p className="text-muted">
          {order.restaurant_name} to {order.address}
          {!isFinal(order.status) && `, about ${order.eta_minutes} min in all`}
        </p>
      </div>
      {error && <p className={alert}>Live updates paused. Reconnecting…</p>}
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.4fr]">
        <section className={panel} aria-label="Progress">
          <Timeline order={order} />
        </section>
        <section className={`${panel} grid gap-5`} aria-label="Items">
          <OrderLines items={order.items} />
          <Total amount={order.total} />
          {problem && (
            <p className={alert} role="alert">
              {problem}
            </p>
          )}
          {canCancel(order.status) && (
            <button
              type="button"
              className={`${button.danger} justify-self-start`}
              disabled={cancelling}
              onClick={() => void cancel(order.id)}
            >
              {cancelling ? "Cancelling…" : "Cancel order"}
            </button>
          )}
        </section>
      </div>
    </>
  );
}

function Timeline({ order }: { order: Order }) {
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
