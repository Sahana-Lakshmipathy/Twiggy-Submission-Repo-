import { useState } from "react";
import { Link, useParams } from "react-router";
import { api } from "../api";
import { canCancel, formatPrice, formatTime, isFinal, STATUS_LABELS } from "../format";
import { useOrderTracking } from "../tracking";
import type { Order, Status } from "../types";

const STEPS: Status[] = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];

export function OrderPage() {
  const { order, error, setOrder } = useOrderTracking(useParams().id!);
  const [cancelling, setCancelling] = useState(false);
  const [problem, setProblem] = useState<string>();

  if (!order) {
    return error ? (
      <p className="problem" role="alert">
        {error.message} <Link to="/orders">See all orders</Link>
      </p>
    ) : (
      <p role="status">Loading your order…</p>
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
      <p>
        <Link to="/orders">All orders</Link>
      </p>
      <h1 aria-live="polite">{STATUS_LABELS[order.status]}</h1>
      <p className="lede">
        {order.restaurant_name} to {order.address}
        {!isFinal(order.status) && `, about ${order.eta_minutes} min in all`}
      </p>
      <Timeline order={order} />
      {error && <p className="warning">Live updates paused. Reconnecting…</p>}
      {problem && (
        <p className="warning" role="alert">
          {problem}
        </p>
      )}
      <ul className="quote-lines">
        {order.items.map((item) => (
          <li key={item.dish_id}>
            <span>
              {item.quantity} × {item.name}
            </span>
            <span className="amount">{formatPrice(item.line_total)}</span>
          </li>
        ))}
      </ul>
      <p className="cart-total">
        <span>Total</span>
        <span className="amount">{formatPrice(order.total)}</span>
      </p>
      {canCancel(order.status) && (
        <button type="button" className="danger" disabled={cancelling} onClick={() => void cancel(order.id)}>
          {cancelling ? "Cancelling…" : "Cancel order"}
        </button>
      )}
    </>
  );
}

function Timeline({ order }: { order: Order }) {
  const times = new Map(order.events.map((event) => [event.status, event.at]));
  const steps = order.status === "CANCELLED" ? order.events.map((event) => event.status) : STEPS;
  return (
    <ol className="timeline">
      {steps.map((status) => {
        const at = times.get(status);
        return (
          <li key={status} className={at ? "done" : ""} aria-current={status === order.status ? "step" : undefined}>
            <span>{STATUS_LABELS[status]}</span>
            {at && <time dateTime={at}>{formatTime(at)}</time>}
          </li>
        );
      })}
    </ol>
  );
}
