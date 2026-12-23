import { dishPhoto } from "../food";
import { formatPrice } from "../format";
import type { CartLine } from "../types";
import { FoodPhoto } from "./FoodPhoto";

/** What was ordered, for checkout and tracking. */
export function OrderLines({ items }: { items: CartLine[] }) {
  return (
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
  );
}

export function Total({ amount }: { amount: number }) {
  return (
    <p className="total">
      <span>Total</span>
      <span className="amount">{formatPrice(amount)}</span>
    </p>
  );
}
