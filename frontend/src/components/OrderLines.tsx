import { dishPhoto } from "../food";
import { formatPrice } from "../format";
import type { CartLine } from "../types";
import { FoodPhoto } from "./FoodPhoto";
import { amount as amountClass } from "./ui";

/** What was ordered, for checkout and tracking. */
export function OrderLines({ items }: { items: CartLine[] }) {
  return (
    <ul className="grid gap-4">
      {items.map((item) => (
        <li key={item.dish_id} className="flex items-center gap-4">
          <FoodPhoto src={dishPhoto(item.name)} className="size-14 rounded-lg" />
          <span className="flex-1">
            {item.quantity} × {item.name}
          </span>
          <span className={amountClass}>{formatPrice(item.line_total)}</span>
        </li>
      ))}
    </ul>
  );
}

export function Total({ amount }: { amount: number }) {
  return (
    <p className="flex justify-between border-t border-line pt-4 text-lg font-semibold">
      <span>Total</span>
      <span className={amountClass}>{formatPrice(amount)}</span>
    </p>
  );
}
