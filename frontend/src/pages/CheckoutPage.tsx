import { ShoppingBagIcon } from "@phosphor-icons/react";
import { Link } from "react-router";
import { ApiError, api } from "../api";
import { useCart } from "../cart";
import { CannotOrder } from "../components/checkout/CannotOrder";
import { Confirm } from "../components/checkout/Confirm";
import { EmptyState } from "../components/EmptyState";
import { LoadState } from "../components/LoadState";
import { button } from "../components/ui";
import { cartItems } from "../format";
import type { CartProblem } from "../types";
import { useLoad } from "../useLoad";

/** Loads a preview for the current cart, and a new one whenever the cart changes. */
export function CheckoutPage() {
  const { cart } = useCart();
  const contents =
    cart &&
    cartItems(cart)
      .map((item) => `${item.dish_id}x${item.quantity}`)
      .join();
  const preview = useLoad(contents ? `preview/${contents}` : null, api.preview);

  if (contents === "") {
    return (
      <EmptyState
        Icon={ShoppingBagIcon}
        className="min-h-[68dvh]"
        title="Your cart is empty"
        text="Add a dish and it shows up here, ready to order."
      >
        <Link to="/" className={button.primary}>
          Find something to eat
        </Link>
      </EmptyState>
    );
  }
  const problems = preview.error instanceof ApiError && preview.error.details.problems;
  if (problems && cart && !preview.loading) return <CannotOrder cart={cart} problems={problems as CartProblem[]} />;
  return (
    <>
      <h1>Check your order</h1>
      <LoadState of={preview} label="Pricing your order">
        {(data) => (
          <Confirm key={data.confirmation_id} preview={data} stale={preview.loading} onPreviewAgain={preview.reload} />
        )}
      </LoadState>
    </>
  );
}
