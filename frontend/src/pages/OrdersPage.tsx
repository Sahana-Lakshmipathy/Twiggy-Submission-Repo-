import { CaretRightIcon, ReceiptIcon } from "@phosphor-icons/react";
import { Link } from "react-router";
import { api } from "../api";
import { EmptyState } from "../components/EmptyState";
import { LoadState } from "../components/LoadState";
import { FoodPhoto } from "../components/FoodPhoto";
import { amount, button, muted } from "../components/ui";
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
            <EmptyState
              Icon={ReceiptIcon}
              className="min-h-[55dvh]"
              title="No orders yet"
              text="Your orders show up here, with live tracking."
            >
              <Link to="/" className={button.primary}>
                Find something to eat
              </Link>
            </EmptyState>
          ) : (
            <ul className="stagger divide-y divide-line rounded-xl border border-line bg-surface" aria-label="Orders">
              {list.map((order) => (
                <li key={order.id} className="relative flex items-center gap-4 p-4 hover:bg-sunken sm:px-5">
                  <FoodPhoto src={dishPhoto(order.items[0]?.name ?? "")} className="size-16 rounded-lg" />
                  <div className="grid min-w-0 flex-1 gap-1">
                    <h2 className="text-base">
                      <Link to={`/orders/${order.id}`} className="after:absolute after:inset-0">
                        {order.restaurant_name}
                      </Link>
                    </h2>
                    <p className={muted}>
                      {formatDay(order.placed_at)} · {plural(countItems(order.items), "item")}
                    </p>
                    <p className="flex items-center gap-2 text-sm font-medium">
                      <span
                        className={`size-2 rounded-full ${isFinal(order.status) ? "bg-muted" : "animate-pulse bg-brand"}`}
                      />
                      {STATUS_LABELS[order.status]}
                    </p>
                  </div>
                  <span className={amount}>{formatPrice(order.total)}</span>
                  <CaretRightIcon size={16} className="text-muted" aria-hidden />
                </li>
              ))}
            </ul>
          )
        }
      </LoadState>
    </>
  );
}
