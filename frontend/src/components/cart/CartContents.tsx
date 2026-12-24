import { ShoppingBagIcon } from "@phosphor-icons/react";
import { useCart } from "../../cart";
import { EmptyState } from "../EmptyState";
import { muted } from "../ui";
import { FullCart } from "./FullCart";

/** The live cart, for the drawer and for beside the chat. The parent must be a flex column. */
export function CartContents({ onLeave }: { onLeave?: () => void }) {
  const { cart } = useCart();
  if (!cart) return <p className={`${muted} p-5`}>Loading your cart…</p>;
  if (cart.restaurants.length === 0) {
    return <EmptyState Icon={ShoppingBagIcon} title="Your cart is empty" text="Add a dish and it shows up here." />;
  }
  return <FullCart cart={cart} onLeave={onLeave} />;
}
