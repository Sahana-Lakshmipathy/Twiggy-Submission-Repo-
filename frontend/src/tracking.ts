import { useEffect, useState } from "react";
import { ApiError, send } from "./api";
import { isFinal } from "./format";
import { serverEvents } from "./serverEvents";
import type { Order } from "./types";

const RETRY_MS = 3000;

export async function* orderUpdates(id: string, signal: AbortSignal): AsyncGenerator<Order> {
  const response = await send(`/api/orders/${encodeURIComponent(id)}/events`, { signal });
  for await (const { data } of serverEvents<Order>(response)) yield data;
}

/** Follows an order live and reconnects if the stream drops before the order is final. */
export function useOrderTracking(id: string) {
  const [order, setOrder] = useState<Order>();
  const [error, setError] = useState<Error>();

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function follow() {
      while (!signal.aborted) {
        try {
          for await (const update of orderUpdates(id, signal)) {
            setOrder(update);
            setError(undefined);
            if (isFinal(update.status)) return;
          }
        } catch (problem) {
          if (signal.aborted) return;
          setError(problem as Error);
          if (problem instanceof ApiError && problem.status >= 400 && problem.status < 500) return;
        }
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      }
    }
    void follow();
    return () => controller.abort();
  }, [id]);

  return { order, error, setOrder };
}
