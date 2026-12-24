import { Link } from "react-router";
import { useCart } from "../../cart";
import { dishPhoto } from "../../food";
import { formatPrice } from "../../format";
import type { Cart } from "../../types";
import { FoodPhoto } from "../FoodPhoto";
import { Total } from "../OrderLines";
import { Stepper } from "../Stepper";
import { alert, amount, button } from "../ui";

/** The dishes by restaurant, the total and the way to checkout. `onLeave` runs when a link is followed. */
export function FullCart({ cart, onLeave }: { cart: Cart; onLeave?: () => void }) {
  const { clear } = useCart();
  return (
    <>
      <div className="flex-1 overflow-y-auto px-5">
        {cart.restaurants.map((restaurant) => (
          <section
            key={restaurant.restaurant_id}
            aria-label={restaurant.restaurant_name}
            className="grid gap-4 border-line py-5 not-first:border-t"
          >
            <Link
              to={`/restaurants/${restaurant.restaurant_id}`}
              className="justify-self-start font-semibold hover:underline"
              onClick={onLeave}
            >
              {restaurant.restaurant_name}
            </Link>
            <ul className="grid gap-4">
              {restaurant.items.map((item) => (
                <li key={item.dish_id} className="flex gap-4">
                  <FoodPhoto src={dishPhoto(item.name)} className="size-18 rounded-lg" />
                  <div className="flex flex-1 flex-col justify-between gap-2">
                    <span className="text-sm">{item.name}</span>
                    <div className="flex items-center justify-between">
                      <Stepper dishId={item.dish_id} name={item.name} quantity={item.quantity} />
                      <span className={amount}>{formatPrice(item.line_total)}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="grid gap-3 px-5 pb-5">
        <Total amount={cart.total} />
        {cart.over_budget && (
          <p className={alert}>This is over your {formatPrice(cart.budget!)} budget. We'll ask you twice.</p>
        )}
        <Link to="/checkout" className={button.primary} onClick={onLeave}>
          Review order
        </Link>
        <button type="button" className={button.secondary} onClick={() => void clear()}>
          Clear cart
        </button>
      </div>
    </>
  );
}
