import { ArrowLeftIcon } from "@phosphor-icons/react";
import { Link, useParams } from "react-router";
import { PageLoader } from "../components/Loader";
import { CancelOrder } from "../components/order/CancelOrder";
import { Timeline } from "../components/order/Timeline";
import { OrderLines, Total } from "../components/OrderLines";
import { alert, muted, panel } from "../components/ui";
import { isFinal, STATUS_LABELS } from "../format";
import { useOrderTracking } from "../tracking";

export function OrderPage() {
  const { order, error, setOrder } = useOrderTracking(useParams().id!);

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
          <CancelOrder order={order} onCancelled={setOrder} />
        </section>
      </div>
    </>
  );
}
