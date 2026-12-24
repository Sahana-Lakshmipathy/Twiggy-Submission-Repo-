import { Link } from "react-router";
import { useCart } from "../../cart";
import { cartItems } from "../../format";
import type { Cart, CartProblem } from "../../types";
import { OrderLines } from "../OrderLines";
import { Unavailable } from "../Unavailable";
import { button } from "../ui";

/** Lists what can't be ordered, restaurant by restaurant, and offers to go on without it. */
export function CannotOrder({ cart, problems }: { cart: Cart; problems: CartProblem[] }) {
  const { setQuantity } = useCart();
  const codes = new Map(problems.map((problem) => [problem.dish_id, problem.code]));
  const groups = cart.restaurants
    .map((restaurant) => ({ ...restaurant, items: restaurant.items.filter((item) => codes.has(item.dish_id)) }))
    .filter((restaurant) => restaurant.items.length > 0);
  const isEverything = cartItems(cart).every((item) => codes.has(item.dish_id));
  const isTooFar = problems.some((problem) => problem.code === "out_of_range");

  return (
    <div className="grid w-full max-w-2xl gap-6">
      <div className="grid gap-2" role="alert">
        <h1>{isEverything ? "Service unavailable" : "Some of your order is unavailable"}</h1>
        <p className="text-muted">
          {isEverything
            ? "Nothing in your cart can be ordered right now."
            : "You can still order the rest of your cart."}
        </p>
      </div>
      {groups.map((group) => (
        <Unavailable
          key={group.restaurant_id}
          code={codes.get(group.items[0]!.dish_id)!}
          restaurantName={group.restaurant_name}
        >
          <OrderLines items={group.items} />
        </Unavailable>
      ))}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={button.primary}
          onClick={() => problems.forEach((problem) => void setQuantity(problem.dish_id, 0))}
        >
          {isEverything ? "Empty the cart" : "Remove these and continue"}
        </button>
        {isTooFar && (
          <Link to="/profile" className={button.secondary}>
            Change address
          </Link>
        )}
      </div>
    </div>
  );
}
