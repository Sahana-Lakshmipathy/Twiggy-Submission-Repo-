import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import {
  cartOfOne,
  cartOfTwo,
  emptyCart,
  fakeBackend,
  json,
  openApp,
  order,
  preview,
  previewOfTwo,
  refusal,
} from "./helpers";

const stream = (...updates: unknown[]) =>
  new Response(updates.map((u) => `event: status\ndata: ${JSON.stringify(u)}\n\n`).join(""));

test("placing uses the previewed confirmation id and opens tracking", async () => {
  const user = userEvent.setup();
  let placed = false;
  const { calls, count } = fakeBackend({
    "GET /api/cart": () => json(placed ? emptyCart : cartOfOne),
    "POST /api/orders/preview": () => json(preview),
    "POST /api/orders": () => {
      placed = true;
      return json([order], 201);
    },
    "GET /api/orders/o1/events": () => stream({ ...order, status: "DELIVERED" }),
  });
  openApp("/checkout");
  await user.click(await screen.findByRole("button", { name: "Place order" }));
  await screen.findByRole("heading", { name: "Delivered" });
  expect(calls.find((call) => call.route === "POST /api/orders")?.body).toEqual({ confirmation_id: "first" });
  await screen.findByRole("button", { name: "Cart" });
  expect(count("POST /api/orders")).toBe(1);
});

test("two restaurants take one yes and become two orders", async () => {
  const user = userEvent.setup();
  const orders = [order, { ...order, id: "o2", restaurant_name: "Chaat Hub" }];
  const { count } = fakeBackend({
    "GET /api/cart": () => json(cartOfTwo),
    "POST /api/orders/preview": () => json(previewOfTwo),
    "POST /api/orders": () => json(orders, 201),
    "GET /api/orders": () => json(orders),
  });
  openApp("/checkout");
  await screen.findByText("Arrives in about 25 min, 2 km away");
  screen.getByText("Arrives in about 40 min, 5 km away");
  screen.getByText(/you'll get 2 orders/);
  await user.click(screen.getByRole("button", { name: "Place order" }));
  await screen.findByRole("heading", { name: "Your orders" });
  await screen.findByRole("link", { name: "Chaat Hub" });
  expect(count("POST /api/orders")).toBe(1);
});

test("a large order asks again and only then uses the second id", async () => {
  const user = userEvent.setup();
  const { calls } = fakeBackend({
    "GET /api/cart": () => json(cartOfOne),
    "POST /api/orders/preview": () => json({ ...preview, total: 2500, second_yes_for: ["total is above ₹2000"] }),
    "POST /api/orders": (body) =>
      (body as { confirmation_id: string }).confirmation_id === "first"
        ? refusal(409, "second_confirmation_required", "Ask again", { confirmation_id: "second" })
        : json([order], 201),
    "GET /api/orders/o1/events": () => stream({ ...order, status: "DELIVERED" }),
  });
  openApp("/checkout");
  await user.click(await screen.findByRole("button", { name: "Place order" }));
  expect((await screen.findByRole("alert")).textContent).toContain("the total is above ₹2000");
  expect(calls.filter((call) => call.route === "POST /api/orders")).toHaveLength(1);
  await user.click(screen.getByRole("button", { name: "Yes, order for ₹2,500" }));
  await screen.findByRole("heading", { name: "Delivered" });
  expect(calls.findLast((call) => call.route === "POST /api/orders")?.body).toEqual({ confirmation_id: "second" });
});

test("an expired preview has to be checked again", async () => {
  const user = userEvent.setup();
  let previews = 0;
  fakeBackend({
    "GET /api/cart": () => json(cartOfOne),
    "POST /api/orders/preview": () => json({ ...preview, confirmation_id: `id${++previews}` }),
    "POST /api/orders": () =>
      refusal(409, "confirmation_expired", "This confirmation id expired; preview the order again"),
  });
  openApp("/checkout");
  await user.click(await screen.findByRole("button", { name: "Place order" }));
  await user.click(await screen.findByRole("button", { name: "Check the order again" }));
  await screen.findByRole("button", { name: "Place order" });
  expect(previews).toBe(2);
});

const problem = (dish_id: string, code: string) => ({ dish_id, code, message: "No" });

test("checkout names the restaurant that is too far away and goes on without it", async () => {
  const user = userEvent.setup();
  let removed = false;
  const { count } = fakeBackend({
    "GET /api/cart": () => json(cartOfTwo),
    "POST /api/orders/preview": () =>
      removed ? json(preview) : refusal(422, "out_of_range", "No", { problems: [problem("D2", "out_of_range")] }),
    "DELETE /api/cart/items/D2": () => {
      removed = true;
      return json(cartOfOne);
    },
  });
  openApp("/checkout");
  await screen.findByRole("heading", { name: "Some of your order is unavailable" });
  screen.getByRole("heading", { name: "Chaat Hub is too far away" });
  screen.getByText("It doesn't deliver to FC Road.");
  expect(screen.queryByText(/Masala Dosa/)).toBeNull();
  screen.getByRole("link", { name: "Change address" });
  await user.click(screen.getByRole("button", { name: "Remove these and continue" }));
  await screen.findByRole("button", { name: "Place order" });
  expect(count("DELETE /api/cart/items/D1")).toBe(0);
});

test("checkout says when nothing in the cart can be ordered", async () => {
  const user = userEvent.setup();
  fakeBackend({
    "GET /api/cart": () => json(cartOfOne),
    "POST /api/orders/preview": () =>
      refusal(409, "restaurant_closed", "No", { problems: [problem("D1", "restaurant_closed")] }),
    "DELETE /api/cart/items/D1": () => json(emptyCart),
  });
  openApp("/checkout");
  await screen.findByRole("heading", { name: "Service unavailable" });
  screen.getByRole("heading", { name: "Dosa House is closed" });
  expect(screen.queryByRole("link", { name: "Change address" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Empty the cart" }));
  await screen.findByText(/Your cart is empty/);
});

test("an order can be cancelled while the restaurant hasn't started", async () => {
  const user = userEvent.setup();
  const cancelled = {
    ...order,
    status: "CANCELLED",
    events: [...order.events, { status: "CANCELLED", at: order.placed_at }],
  };
  fakeBackend({
    "GET /api/orders/o1/events": () =>
      new Response(
        new ReadableStream({
          start: (controller) =>
            controller.enqueue(new TextEncoder().encode(`event: status\ndata: ${JSON.stringify(order)}\n\n`)),
        }),
      ),
    "POST /api/orders/o1/cancel": () => json(cancelled),
  });
  openApp("/orders/o1");
  await user.click(await screen.findByRole("button", { name: "Cancel order" }));
  await screen.findByRole("heading", { name: "Cancelled" });
  await waitFor(() => expect(screen.queryByRole("button", { name: "Cancel order" })).toBeNull());
});

test("an unknown order says so", async () => {
  fakeBackend({ "GET /api/orders/nope/events": () => refusal(404, "not_found", "Order not found") });
  openApp("/orders/nope");
  expect((await screen.findByRole("alert")).textContent).toContain("Order not found");
});
