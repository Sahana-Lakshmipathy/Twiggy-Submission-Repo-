import { ShoppingBagIcon, XIcon } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { useCart } from "../cart";
import { cartItems, countItems } from "../format";
import { CartContents } from "./cart/CartContents";
import { alert, button } from "./ui";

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
            <CartContents onLeave={close} />
          </>
        )}
      </dialog>
    </>
  );
}
