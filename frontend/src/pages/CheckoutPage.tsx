import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError, api } from "../api";
import { useCart } from "../cart";
import { LoadState } from "../components/LoadState";
import { formatPrice, formatTime } from "../format";
import type { Preview } from "../types";
import { useLoad } from "../useLoad";

/** Loads a preview for the current cart, and a new one whenever the cart changes. */
export function CheckoutPage() {
  const { cart } = useCart();
  const isEmpty = cart?.items.length === 0;
  const contents = cart?.items.map((item) => `${item.dish_id}x${item.quantity}`).join();
  const preview = useLoad(contents ? `preview/${contents}` : null, api.preview);

  if (isEmpty) {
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
      const order = await api.placeOrder(confirmationId);
      await navigate(`/orders/${order.id}`, { replace: true });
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
    <section className="quote">
      <h2>{preview.restaurant_name}</h2>
      <ul className="quote-lines">
        {preview.items.map((item) => (
          <li key={item.dish_id}>
            <span>
              {item.quantity} × {item.name}
            </span>
            <span className="amount">{formatPrice(item.line_total)}</span>
          </li>
        ))}
      </ul>
      <p className="cart-total">
        <span>Total</span>
        <span className="amount">{formatPrice(preview.total)}</span>
      </p>
      <dl>
        <dt>Deliver to</dt>
        <dd>
          {preview.address} <Link to="/profile">Change</Link>
        </dd>
        <dt>Arrives in</dt>
        <dd>
          about {preview.eta_minutes} min, {preview.distance_km} km away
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
