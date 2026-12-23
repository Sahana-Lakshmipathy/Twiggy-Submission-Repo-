import { ShoppingBagIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError, api } from "../api";
import { useCart } from "../cart";
import { EmptyState } from "../components/EmptyState";
import { LoadState } from "../components/LoadState";
import { OrderLines, Total } from "../components/OrderLines";
import { Unavailable } from "../components/Unavailable";
import { alert, button, link, muted, panel } from "../components/ui";
import { cartItems, formatPrice, formatTime } from "../format";
import type { Cart, CartProblem, Preview } from "../types";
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

/** Lists what can't be ordered, restaurant by restaurant, and offers to go on without it. */
function CannotOrder({ cart, problems }: { cart: Cart; problems: CartProblem[] }) {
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

interface ConfirmProps {
  preview: Preview;
  stale: boolean;
  onPreviewAgain: () => void;
}

function Confirm({ preview, stale, onPreviewAgain }: ConfirmProps) {
  const { refresh } = useCart();
  const navigate = useNavigate();
  const [confirmationId, setConfirmationId] = useState(preview.confirmation_id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const askingAgain = confirmationId !== preview.confirmation_id;

  async function place() {
    setBusy(true);
    try {
      const orders = await api.placeOrder(confirmationId);
      await navigate(orders.length === 1 ? `/orders/${orders[0]!.id}` : "/orders", { replace: true });
      void refresh();
    } catch (problem) {
      if (problem instanceof ApiError && problem.code === "second_confirmation_required") {
        setConfirmationId(String(problem.details.confirmation_id));
      } else {
        setError((problem as Error).message);
      }
      setBusy(false);
    }
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
      <div className="grid gap-6">
        {preview.deliveries.map((delivery) => (
          <section key={delivery.restaurant_id} className={`${panel} grid gap-5`}>
            <div className="grid gap-1">
              <h2>{delivery.restaurant_name}</h2>
              <p className={muted}>
                Arrives in about {delivery.eta_minutes} min, {delivery.distance_km} km away
              </p>
            </div>
            <OrderLines items={delivery.items} />
          </section>
        ))}
      </div>
      <section className={`${panel} grid gap-5 lg:sticky lg:top-24`} aria-label="Summary">
        <div className="grid gap-1 text-sm">
          <p className="text-muted">Deliver to</p>
          <p>
            {preview.address}{" "}
            <Link to="/profile" className={link}>
              Change
            </Link>
          </p>
        </div>
        {preview.deliveries.length > 1 && (
          <p className={muted}>
            Each restaurant delivers separately, so you'll get {preview.deliveries.length} orders.
          </p>
        )}
        <Total amount={preview.total} />
        {error ? (
          <div className="grid gap-4" role="alert">
            <p className={alert}>{error}</p>
            <button type="button" className={button.primary} onClick={onPreviewAgain}>
              Check the order again
            </button>
          </div>
        ) : (
          <>
            {askingAgain && (
              <p className={alert} role="alert">
                Just checking: the {preview.second_yes_for.join(" and the ")}. Still want it?
              </p>
            )}
            <button type="button" className={button.primary} disabled={busy || stale} onClick={() => void place()}>
              {busy ? "One moment…" : askingAgain ? `Yes, order for ${formatPrice(preview.total)}` : "Place order"}
            </button>
            <p className={muted}>This price holds until {formatTime(preview.expires_at)}.</p>
          </>
        )}
      </section>
    </div>
  );
}
