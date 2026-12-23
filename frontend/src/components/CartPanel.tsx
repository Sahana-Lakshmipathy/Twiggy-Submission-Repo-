import { ShoppingBagIcon, XIcon } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { useCart } from "../cart";
import { dishPhoto } from "../food";
import { cartItems, countItems, formatPrice } from "../format";
import type { Cart } from "../types";
import { FoodPhoto } from "./FoodPhoto";
import { Total } from "./OrderLines";
import { Stepper } from "./Stepper";
import { alert, amount, button, muted } from "./ui";

/** The cart button in the header, and the drawer it opens. */
export function CartPanel() {
  const { cart, notice } = useCart();
  const drawer = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const count = cart ? countItems(cartItems(cart)) : 0;
  const show = () => {
    setOpen(true);
    drawer.current?.showModal();
  };
  const close = () => drawer.current?.close();

  return (
    <>
      <button type="button" className={button.secondary} onClick={show}>
        <ShoppingBagIcon aria-hidden /> <span className="max-sm:sr-only">Cart</span>{" "}
        {count > 0 && (
          <span
            key={count}
            className="animate-pop rounded-full bg-brand px-2 py-0.5 text-xs text-on-brand tabular-nums"
          >
            {count} <span className="sr-only">{count === 1 ? "item" : "items"}</span>
          </span>
        )}
      </button>
      <dialog
        ref={drawer}
        aria-label="Cart"
        className="ms-auto h-dvh max-h-none w-full max-w-md flex-col bg-surface text-ink backdrop:animate-fade backdrop:bg-black/50 open:flex open:animate-slide-in sm:border-s sm:border-line"
        onClick={(event) => event.target === drawer.current && close()}
        onClose={() => setOpen(false)}
      >
        {open && (
          <>
            <div className="flex items-center justify-between border-b border-line py-3 ps-5 pe-3">
              <h2>Your cart</h2>
              <button type="button" className={button.icon} aria-label="Close cart" onClick={close}>
                <XIcon aria-hidden />
              </button>
            </div>
            {notice && <p className={`${alert} mx-5 mt-4`}>{notice}</p>}
            {!cart && <p className={`${muted} p-5`}>Loading your cart…</p>}
            {cart && count === 0 && <EmptyCart />}
            {cart && count > 0 && <FullCart cart={cart} onLeave={close} />}
          </>
        )}
      </dialog>
    </>
  );
}

function EmptyCart() {
  return (
    <div className="grid flex-1 place-content-center justify-items-center gap-3 p-8 text-center">
      <ShoppingBagIcon size={40} weight="light" className="text-muted" aria-hidden />
      <p className="font-semibold">Nothing here yet</p>
      <p className={muted}>Add a dish and it shows up here.</p>
    </div>
  );
}

function FullCart({ cart, onLeave }: { cart: Cart; onLeave: () => void }) {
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
