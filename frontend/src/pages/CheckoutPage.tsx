import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError, api } from "../api";
import { useCart } from "../cart";
import { LoadState } from "../components/LoadState";
import { OrderLines, Total } from "../components/OrderLines";
import { cartItems, formatPrice, formatTime } from "../format";
import type { Preview } from "../types";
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
      <p className="empty">
        Your cart is empty. <Link to="/">Find something to eat</Link>
      </p>
    );
  }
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
    <section className="panel">
      {preview.deliveries.map((delivery) => (
        <div key={delivery.restaurant_id} className="delivery">
          <h2>{delivery.restaurant_name}</h2>
          <p className="muted">
            Arrives in about {delivery.eta_minutes} min, {delivery.distance_km} km away
          </p>
          <OrderLines items={delivery.items} />
        </div>
      ))}
      <Total amount={preview.total} />
      {preview.deliveries.length > 1 && (
        <p className="muted">Each restaurant delivers separately, so you'll get {preview.deliveries.length} orders.</p>
      )}
      <dl>
        <dt>Deliver to</dt>
        <dd>
          {preview.address} <Link to="/profile">Change</Link>
        </dd>
      </dl>
      {error ? (
        <div className="problem" role="alert">
          <p>{error}</p>
          <button type="button" onClick={onPreviewAgain}>
            Check the order again
          </button>
        </div>
      ) : (
        <>
          {askingAgain && (
            <p className="warning" role="alert">
              Just checking: the {preview.second_yes_for.join(" and the ")}. Still want it?
            </p>
          )}
          <button type="button" disabled={busy || stale} onClick={() => void place()}>
            {busy ? "One moment…" : askingAgain ? `Yes, order for ${formatPrice(preview.total)}` : "Place order"}
          </button>
          <p className="muted">This price holds until {formatTime(preview.expires_at)}.</p>
        </>
      )}
    </section>
  );
}
