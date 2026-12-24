import { useState } from "react";
import { useNavigate } from "react-router";
import { ApiError, api } from "./api";
import { useCart } from "./cart";
import type { Preview } from "./types";

/** Places a previewed order and opens it. The backend may ask for a second yes first. */
export function usePlaceOrder(preview: Preview) {
  const { refresh } = useCart();
  const navigate = useNavigate();
  const [confirmationId, setConfirmationId] = useState(preview.confirmation_id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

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

  return { place, busy, error, askingAgain: confirmationId !== preview.confirmation_id };
}
