import { Link } from "react-router";
import { api } from "../api";
import { LoadState } from "../components/LoadState";
import { FoodPhoto } from "../components/FoodPhoto";
import { dishPhoto } from "../food";
import { countItems, formatDay, formatPrice, isFinal, plural, STATUS_LABELS } from "../format";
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
                <li key={order.id} className="row">
                  <FoodPhoto src={dishPhoto(order.items[0]?.name ?? "")} />
                  <div>
                    <h2>
                      <Link to={`/orders/${order.id}`}>{order.restaurant_name}</Link>
                    </h2>
                    <p className="muted">
                      {formatDay(order.placed_at)} · {plural(countItems(order.items), "item")}
                    </p>
                    <p className={isFinal(order.status) ? "badge" : "badge live"}>{STATUS_LABELS[order.status]}</p>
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
