import { Link } from "react-router";
import { api } from "../api";
import { LoadState } from "../components/LoadState";
import { countItems, formatDay, formatPrice, plural, STATUS_LABELS } from "../format";
import { useLoad } from "../useLoad";

export function OrdersPage() {
  const orders = useLoad("orders", api.orders);
  return (
    <>
      <h1>Your orders</h1>
      <LoadState of={orders} label="Loading your orders">
        {(list) =>
          list.length === 0 ? (
            <p className="empty">
              No orders yet. <Link to="/">Find something to eat</Link>
            </p>
          ) : (
            <ul className="rows" aria-label="Orders">
              {list.map((order) => (
                <li key={order.id} className="row restaurant">
                  <div className="row-text">
                    <h3>
                      <Link to={`/orders/${order.id}`}>{order.restaurant_name}</Link>
                    </h3>
                    <p className="muted">
                      {formatDay(order.placed_at)} · {plural(countItems(order.items), "item")}
                    </p>
                    <p>{STATUS_LABELS[order.status]}</p>
                  </div>
                  <span className="amount">{formatPrice(order.total)}</span>
                </li>
              ))}
            </ul>
          )
        }
      </LoadState>
    </>
  );
}
