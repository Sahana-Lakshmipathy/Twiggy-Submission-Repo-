import { dishPhoto } from "../food";
import { formatPrice } from "../format";
import type { CartLine } from "../types";
import { FoodPhoto } from "./FoodPhoto";

/** What was ordered and what it costs, for checkout and tracking. */
export function OrderLines({ items, total }: { items: CartLine[]; total: number }) {
  return (
    <>
      <ul className="order-lines">
        {items.map((item) => (
          <li key={item.dish_id}>
            <FoodPhoto src={dishPhoto(item.name)} />
            <span>
              {item.quantity} × {item.name}
            </span>
            <span className="amount">{formatPrice(item.line_total)}</span>
          </li>
        ))}
      </ul>
      <p className="total">
        <span>Total</span>
        <span className="amount">{formatPrice(total)}</span>
      </p>
    </>
  );
}
