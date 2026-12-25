import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { toFilters } from "../../src/search";
import type { Cart } from "../../src/types";
import { cartOfOne, cartOfTwo, dish, emptyCart, fakeBackend, json, openApp, openCart, refusal } from "./helpers";
import { scrollToEnd } from "./setup";

test("page filters become backend filters", () => {
  const params = new URLSearchParams("q=dosa&spice=hot&max_price=300&show=restaurants&junk=1");
  expect(String(toFilters(params, false))).toBe("limit=12&q=dosa&max_price=300&min_spice=4");
  expect(String(toFilters(params, true))).toBe("limit=12&q=dosa&max_price=300");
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
    expect(Object.fromEntries(last!.query)).toEqual({ limit: "12", q: "chaat", max_price: "300" });
  });
});

test("a search shows the restaurants that match above the dishes", async () => {
  const user = userEvent.setup();
  const restaurants = Array.from({ length: 5 }, (_, i) => ({
    ...restaurant,
    id: `R${i}`,
    name: `Dragon Hub ${i}`,
    distance_km: 2,
    eta_minutes: 30,
    price_from: 90,
    suitable_dishes: 3,
  }));
  const { calls, count } = fakeBackend({ "GET /api/restaurants": () => json(restaurants) });
  openApp();
  await screen.findByRole("heading", { name: "Masala Dosa" });
  expect(count("GET /api/restaurants")).toBe(0);
  await user.type(screen.getByRole("searchbox"), "chinese{Enter}");
  const section = within(await screen.findByRole("region", { name: "Restaurants" }));
  expect(calls.find((call) => call.route === "GET /api/restaurants")?.query.get("q")).toBe("chinese");
  expect(section.getAllByRole("link")).toHaveLength(4);
  screen.getByRole("heading", { name: "Masala Dosa" });
  await user.click(section.getByRole("button", { name: "See all" }));
  await screen.findByRole("heading", { name: "Dragon Hub 4" });
  expect(screen.queryByRole("heading", { name: "Masala Dosa" })).toBeNull();
});

const page = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => ({ ...dish, id: `D${from + i}`, name: `Dish ${from + i}` }));

test("scrolling loads the next page until there are no more", async () => {
  const { calls } = fakeBackend({
    "GET /api/dishes": (_, query) => json(query.get("offset") === "12" ? page(12, 5) : page(0, 12)),
  });
  openApp();
  await screen.findByRole("heading", { name: "Dish 11" });
  expect(calls.at(-1)!.query.has("offset")).toBe(false);
  await scrollToEnd();
  await screen.findByRole("heading", { name: "Dish 16" });
  screen.getByRole("heading", { name: "Dish 0" });
  screen.getByText("That's all 17 dishes.");
});

test("a failed page keeps the list and can be retried", async () => {
  const user = userEvent.setup();
  let healthy = false;
  fakeBackend({
    "GET /api/dishes": (_, query) => {
      if (!query.has("offset")) return json(page(0, 12));
      return healthy ? json(page(12, 1)) : new Response("", { status: 500 });
    },
  });
  openApp();
  await screen.findByRole("heading", { name: "Dish 11" });
  await scrollToEnd();
  await screen.findByRole("alert");
  screen.getByRole("heading", { name: "Dish 0" });
  healthy = true;
  await user.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByRole("heading", { name: "Dish 12" });
});

test("a new search drops the pages of the old one", async () => {
  const user = userEvent.setup();
  fakeBackend({
    "GET /api/dishes": (_, query) => json(query.has("q") ? [dish] : page(Number(query.get("offset") ?? 0), 12)),
  });
  openApp();
  await screen.findByRole("heading", { name: "Dish 11" });
  await scrollToEnd();
  await screen.findByRole("heading", { name: "Dish 23" });
  await user.type(screen.getByRole("searchbox"), "dosa{Enter}");
  await screen.findByRole("heading", { name: "Masala Dosa" });
  expect(screen.queryByRole("heading", { name: /^Dish/ })).toBeNull();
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
  await cart.findByText("Your cart is empty");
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
  (await openCart(user)).getByText("Your cart is empty");
});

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

test.each([
  { is_open: false, in_range: true, title: "Dosa House is closed", label: "closed" },
  { is_open: true, in_range: false, title: "Dosa House is too far away", label: "too far away" },
])("a menu that can't be ordered from says: $title", async ({ is_open, in_range, title, label }) => {
  fakeBackend({
    "GET /api/restaurants/R1/menu": () =>
      json({ restaurant: { ...restaurant, is_open }, in_range, dishes: [{ ...dish, blocked_by: [] }] }),
  });
  openApp("/restaurants/R1");
  await screen.findByRole("heading", { name: title });
  screen.getByText(label);
  expect(screen.queryByRole("button", { name: "Add Masala Dosa" })).toBeNull();
});

test("the menu explains blocked dishes and offers no way to add them", async () => {
  const user = userEvent.setup();
  const chikki = { ...dish, id: "D2", name: "Peanut Chikki", blocked_by: ["contains peanut"] };
  fakeBackend({
    "GET /api/restaurants/R1/menu": () =>
      json({ restaurant, in_range: true, dishes: [{ ...dish, blocked_by: [] }, chikki] }),
  });
  openApp("/restaurants/R1");
  await screen.findByRole("heading", { name: "Masala Dosa" });
  expect(screen.queryByText("Peanut Chikki")).toBeNull();
  await user.click(screen.getByLabelText("Show 1 that don't fit your profile"));
  screen.getByText("contains peanut");
  expect(screen.queryByRole("button", { name: "Add Peanut Chikki" })).toBeNull();
});
