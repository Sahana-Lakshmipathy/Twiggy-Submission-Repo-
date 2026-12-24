import { Link } from "react-router";
import { formatPrice, formatTime } from "../../format";
import { usePlaceOrder } from "../../usePlaceOrder";
import type { Preview } from "../../types";
import { Total } from "../OrderLines";
import { alert, button, link, muted, panel } from "../ui";

export interface ConfirmProps {
  preview: Preview;
  /** A newer preview is on its way. */
  stale: boolean;
  onPreviewAgain: () => void;
}

/** Where it goes, what it costs, and the button that orders it. */
export function OrderSummary({ preview, stale, onPreviewAgain }: ConfirmProps) {
  const { place, busy, error, askingAgain } = usePlaceOrder(preview);
  return (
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
        <p className={muted}>Each restaurant delivers separately, so you'll get {preview.deliveries.length} orders.</p>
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
  );
}
