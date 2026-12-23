import { ShoppingBag } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "react-router";
import { useCart } from "../cart";
import { dishPhoto } from "../food";
import { cartItems, countItems, formatPrice, plural } from "../format";
import { FoodPhoto } from "./FoodPhoto";
import { Total } from "./OrderLines";
import { Stepper } from "./Stepper";

/** Beside the page on wide screens; a bar that opens into a sheet on narrow ones. */
export function CartPanel() {
  const { cart, clear } = useCart();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const count = cart ? countItems(cartItems(cart)) : 0;

  return (
    <aside className={open ? "cart open" : "cart"} aria-label="Cart">
      <button type="button" className="cart-bar" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{open ? "Hide cart" : "View cart"}</span>
        <span>{cart && count > 0 ? `${plural(count, "item")}, ${formatPrice(cart.total)}` : "Empty"}</span>
      </button>
      <div className="cart-body">
        <h2>Your cart</h2>
        {!cart && <p className="muted">Loading your cart…</p>}
        {cart && count === 0 && (
          <div className="cart-empty">
            <ShoppingBag aria-hidden />
            <p className="muted">Nothing here yet. Add a dish and it shows up here.</p>
          </div>
        )}
        {cart && count > 0 && (
          <>
            {cart.restaurants.map((restaurant) => (
              <section
                key={restaurant.restaurant_id}
                className="cart-restaurant"
                aria-label={restaurant.restaurant_name}
              >
                <p>
                  From <Link to={`/restaurants/${restaurant.restaurant_id}`}>{restaurant.restaurant_name}</Link>
                </p>
                <ul className="cart-lines">
                  {restaurant.items.map((item) => (
                    <li key={item.dish_id}>
                      <FoodPhoto src={dishPhoto(item.name)} />
                      <span>{item.name}</span>
                      <Stepper dishId={item.dish_id} name={item.name} quantity={item.quantity} />
                      <span className="amount">{formatPrice(item.line_total)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            <Total amount={cart.total} />
            {cart.over_budget && (
              <p className="warning">This is over your {formatPrice(cart.budget!)} budget. We'll ask you twice.</p>
            )}
            {pathname !== "/checkout" && (
              <Link to="/checkout" className="button" onClick={() => setOpen(false)}>
                Review order
              </Link>
            )}
            <button type="button" className="quiet" onClick={() => void clear()}>
              Clear cart
            </button>
          </>
        )}
      </div>
    </aside>
  );
}
