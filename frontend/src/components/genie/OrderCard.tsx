import { Link } from "react-router";
import { formatPrice, STATUS_LABELS } from "../../format";
import { useOrderTracking } from "../../tracking";
import type { Order } from "../../types";
import { CancelOrder } from "../order/CancelOrder";
import { Timeline } from "../order/Timeline";
import { link, muted, panel } from "../ui";

/** An order whose progress moves on by itself while the user chats. */
export function OrderCard({ order }: { order: Order }) {
  const { order: tracked, setOrder } = useOrderTracking(order.id);
  const latest = tracked ?? order;
  return (
    <section className={`${panel} grid max-w-xl animate-rise gap-5`} aria-label={`Order from ${order.restaurant_name}`}>
      <div>
        <h3 className="font-semibold" aria-live="polite">
          {STATUS_LABELS[latest.status]}
        </h3>
        <p className={muted}>
          {order.restaurant_name}, {formatPrice(order.total)}
        </p>
      </div>
      <Timeline order={latest} />
      <CancelOrder order={latest} onCancelled={setOrder} />
      <Link to={`/orders/${order.id}`} className={`${link} justify-self-start text-sm`}>
        See the order
      </Link>
    </section>
  );
}
