import { OrderLines } from "../OrderLines";
import { muted, panel } from "../ui";
import { type ConfirmProps, OrderSummary } from "./OrderSummary";

/** What each restaurant delivers, beside the summary. */
export function Confirm(props: ConfirmProps) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
      <div className="grid gap-6">
        {props.preview.deliveries.map((delivery) => (
          <section key={delivery.restaurant_id} className={`${panel} grid gap-5`}>
            <div className="grid gap-1">
              <h2>{delivery.restaurant_name}</h2>
              <p className={muted}>
                Arrives in about {delivery.eta_minutes} min, {delivery.distance_km} km away
              </p>
            </div>
            <OrderLines items={delivery.items} />
          </section>
        ))}
      </div>
      <OrderSummary {...props} />
    </div>
  );
}
