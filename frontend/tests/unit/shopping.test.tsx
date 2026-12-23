import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { toFilters } from "../../src/pages/BrowsePage";
import type { Cart } from "../../src/types";
import { cartOfOne, cartOfTwo, dish, emptyCart, fakeBackend, json, openApp, openCart, refusal } from "./helpers";

test("page filters become backend filters", () => {
  const params = new URLSearchParams("q=dosa&spice=hot&max_price=300&show=restaurants&junk=1");
  expect(String(toFilters(params, false))).toBe("limit=30&q=dosa&max_price=300&min_spice=4");
  expect(String(toFilters(params, true))).toBe("limit=30&q=dosa&max_price=300");
});

test("searching and filtering ask the backend again", async () => {
  const user = userEvent.setup();
  const { calls } = fakeBackend({});
  openApp();
  await screen.findByRole("heading", { name: "Masala Dosa" });
  await user.type(screen.getByRole("searchbox"), " chaat {Enter}");
  await user.selectOptions(screen.getByLabelText("Price"), "300");
  await waitFor(() => {
    const last = calls.filter((call) => call.route === "GET /api/dishes").at(-1);
    expect(Object.fromEntries(last!.query)).toEqual({ limit: "30", q: "chaat", max_price: "300" });
  });
});

test("a failed search can be retried", async () => {
  const user = userEvent.setup();
  let healthy = false;
  fakeBackend({ "GET /api/dishes": () => (healthy ? json([dish]) : new Response("", { status: 500 })) });
  openApp();
  await screen.findByRole("alert");
  healthy = true;
  await user.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByRole("heading", { name: "Masala Dosa" });
});

test("adding, stepping and removing keep the cart panel live", async () => {
  const user = userEvent.setup();
  const [dosaHouse] = cartOfOne.restaurants;
  const items = [{ ...dosaHouse!.items[0]!, quantity: 2, line_total: 400 }];
  const two: Cart = { ...cartOfOne, restaurants: [{ ...dosaHouse!, items, total: 400 }], total: 400 };
  const { calls } = fakeBackend({
    "POST /api/cart/items": () => json(cartOfOne),
    "PATCH /api/cart/items/D1": () => json(two),
    "DELETE /api/cart/items/D1": () => json(emptyCart),
  });
  openApp();
  await user.click(await screen.findByRole("button", { name: "Add Masala Dosa" }));
  await screen.findByRole("button", { name: "Cart 1 item" });
  const cart = await openCart(user);
  cart.getByText("Dosa House");
  await user.click(cart.getByRole("button", { name: "One more Masala Dosa" }));
  await waitFor(() => expect(cart.getAllByText("₹400")).toHaveLength(2));
  expect(calls.at(-1)?.body).toEqual({ quantity: 2 });
});

test("the last one is removed, not set to zero", async () => {
  const user = userEvent.setup();
  fakeBackend({ "GET /api/cart": () => json(cartOfOne), "DELETE /api/cart/items/D1": () => json(emptyCart) });
  openApp();
  const cart = await openCart(user);
  await user.click(await cart.findByRole("button", { name: "Remove Masala Dosa" }));
  await cart.findByText("Nothing here yet");
});

test("a dish from another restaurant joins the cart", async () => {
  const user = userEvent.setup();
  const { count } = fakeBackend({
    "GET /api/cart": () => json(cartOfOne),
    "GET /api/dishes": () => json([{ ...dish, id: "D2", name: "Bhel Puri" }]),
    "POST /api/cart/items": () => json(cartOfTwo),
  });
  openApp();
  await user.click(await screen.findByRole("button", { name: "Add Bhel Puri" }));
  const cart = await openCart(user);
  const chaatHub = within(await cart.findByRole("region", { name: "Chaat Hub" }));
  chaatHub.getByText("Bhel Puri");
  within(cart.getByRole("region", { name: "Dosa House" })).getByText("Masala Dosa");
  cart.getByText("₹400");
  expect(count("DELETE /api/cart")).toBe(0);
});

test("a refused dish says why and leaves the cart alone", async () => {
  const user = userEvent.setup();
  fakeBackend({
    "POST /api/cart/items": () => refusal(409, "restaurant_closed", "Dosa House is closed and not taking orders"),
  });
  openApp();
  await user.click(await screen.findByRole("button", { name: "Add Masala Dosa" }));
  await screen.findByText("Dosa House is closed and not taking orders");
  await user.click(screen.getByRole("button", { name: "Dismiss" }));
  expect(screen.queryByText(/not taking orders/)).toBeNull();
  (await openCart(user)).getByText("Nothing here yet");
});

test("the menu explains blocked dishes and offers no way to add them", async () => {
  const user = userEvent.setup();
  const restaurant = {
    id: "R1",
    name: "Dosa House",
    city: "Pune",
    cuisine: "South Indian",
    description: "Fresh.",
    rating: 4,
    open_hours: "10:00-23:00",
    is_open: true,
    price_band: 1,
  };
  const chikki = { ...dish, id: "D2", name: "Peanut Chikki", blocked_by: ["contains peanut"] };
  fakeBackend({
    "GET /api/restaurants/R1/menu": () => json({ restaurant, dishes: [{ ...dish, blocked_by: [] }, chikki] }),
  });
  openApp("/restaurants/R1");
  await screen.findByRole("heading", { name: "Masala Dosa" });
  expect(screen.queryByText("Peanut Chikki")).toBeNull();
  await user.click(screen.getByLabelText("Show 1 that don't fit your profile"));
  screen.getByText("contains peanut");
  expect(screen.queryByRole("button", { name: "Add Peanut Chikki" })).toBeNull();
});
