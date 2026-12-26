import { useState } from "react";
import { api } from "../../api";
import { canCancel, isFinal } from "../../format";
import type { Order } from "../../types";
import { alert, button, muted } from "../ui";

/** The button goes once it is too late to cancel, and says why. The reason a cancel failed stays. */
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
        <div className="grid justify-items-start gap-2">
          <button type="button" className={button.danger} disabled={cancelling} onClick={() => void cancel()}>
            {cancelling ? "Cancelling…" : "Cancel order"}
          </button>
          <p className={muted}>You can cancel until the restaurant starts cooking.</p>
        </div>
      )}
      {!canCancel(order.status) && !isFinal(order.status) && (
        <p className={muted}>It can't be cancelled any more, because the restaurant has started cooking.</p>
      )}
    </>
  );
}
