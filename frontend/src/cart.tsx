import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { ApiError, api } from "./api";
import type { Cart } from "./types";

interface Notice {
  message: string;
  action?: { label: string; run: () => void };
}

interface CartStore {
  cart: Cart | undefined;
  notice: Notice | undefined;
  dismissNotice: () => void;
  isPending: (dishId: string) => boolean;
  add: (dishId: string) => Promise<void>;
  setQuantity: (dishId: string, quantity: number) => Promise<void>;
  clear: () => Promise<void>;
  refresh: () => Promise<void>;
}

const CartContext = createContext<CartStore | null>(null);

/**
 * The live cart. Anything that changes the cart outside these functions, such as the
 * Genie chat, calls refresh() and every view follows.
 */
export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<Cart>();
  const [notice, setNotice] = useState<Notice>();
  const [pending, setPending] = useState<string[]>([]);
  const queue = useRef(Promise.resolve());

  // One change at a time, so a slow early answer can't overwrite a later one.
  const run = useCallback(
    (id: string, change: () => Promise<Cart>, onError?: (error: unknown) => Notice | undefined) => {
      setPending((ids) => [...ids, id]);
      queue.current = queue.current.then(async () => {
        try {
          setCart(await change());
          setNotice(undefined);
        } catch (error) {
          setNotice(onError?.(error) ?? { message: (error as Error).message });
        } finally {
          setPending((ids) => ids.toSpliced(ids.indexOf(id), 1));
        }
      });
      return queue.current;
    },
    [],
  );

  const refresh = useCallback(() => run("refresh", () => api.cart()), [run]);
  useEffect(() => void refresh(), [refresh]);

  const add = (dishId: string) =>
    run(
      dishId,
      () => api.addItem(dishId),
      (error) =>
        error instanceof ApiError && error.code === "other_restaurant"
          ? {
              message: "Your cart holds dishes from another restaurant.",
              action: { label: "Clear it and add this", run: () => void replaceWith(dishId) },
            }
          : undefined,
    );
  const replaceWith = (dishId: string) => run(dishId, () => api.clearCart().then(() => api.addItem(dishId)));

  const store: CartStore = {
    cart,
    notice,
    dismissNotice: () => setNotice(undefined),
    isPending: (dishId) => pending.includes(dishId),
    add,
    setQuantity: (dishId, quantity) =>
      run(dishId, () => (quantity > 0 ? api.setQuantity(dishId, quantity) : api.removeItem(dishId))),
    clear: () => run("clear", api.clearCart),
    refresh,
  };
  return <CartContext value={store}>{children}</CartContext>;
}

export function useCart(): CartStore {
  const store = useContext(CartContext);
  if (!store) throw new Error("useCart needs a CartProvider");
  return store;
}
