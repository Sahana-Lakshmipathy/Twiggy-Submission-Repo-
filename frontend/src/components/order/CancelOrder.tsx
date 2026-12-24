import { useState } from "react";
import { api } from "../../api";
import { canCancel } from "../../format";
import type { Order } from "../../types";
import { alert, button } from "../ui";

/** The button goes once it is too late to cancel, but the reason a cancel failed stays. */
export function CancelOrder({ order, onCancelled }: { order: Order; onCancelled: (order: Order) => void }) {
  const [cancelling, setCancelling] = useState(false);
  const [problem, setProblem] = useState<string>();

  async function cancel() {
    setCancelling(true);
    setProblem(undefined);
    try {
      onCancelled(await api.cancelOrder(order.id));
    } catch (reason) {
      setProblem((reason as Error).message);
    }
    setCancelling(false);
  }

  return (
    <>
      {problem && (
        <p className={alert} role="alert">
          {problem}
        </p>
      )}
      {canCancel(order.status) && (
        <button
          type="button"
          className={`${button.danger} justify-self-start`}
          disabled={cancelling}
          onClick={() => void cancel()}
        >
          {cancelling ? "Cancelling…" : "Cancel order"}
        </button>
      )}
    </>
  );
}
