import { useGenie } from "../../genie";
import { formatPrice } from "../../format";
import type { Preview } from "../../types";
import { OrderLines, Total } from "../OrderLines";
import { button, muted, panel } from "../ui";

/** The order as it would be placed. Its buttons say yes or no in the chat, until the talk moves on. */
export function PreviewCard({ preview, isLatest }: { preview: Preview; isLatest: boolean }) {
  const { say, waiting } = useGenie();
  return (
    <section className={`${panel} grid max-w-xl animate-rise gap-5`} aria-label="Your order">
      {preview.deliveries.map((delivery) => (
        <div key={delivery.restaurant_id} className="grid gap-3">
          <div>
            <h3 className="font-semibold">{delivery.restaurant_name}</h3>
            <p className={muted}>Arrives in about {delivery.eta_minutes} min</p>
          </div>
          <OrderLines items={delivery.items} />
        </div>
      ))}
      <Total amount={preview.total} />
      <p className={muted}>Deliver to {preview.address}</p>
      {isLatest && (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className={button.primary}
            disabled={waiting}
            onClick={() => say("Yes, place the order")}
          >
            Yes, order for {formatPrice(preview.total)}
          </button>
          <button type="button" className={button.secondary} disabled={waiting} onClick={() => say("No, not yet")}>
            Not yet
          </button>
        </div>
      )}
    </section>
  );
}
