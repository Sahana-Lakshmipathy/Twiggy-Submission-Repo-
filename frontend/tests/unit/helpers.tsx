import { render, screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { vi } from "vitest";
import { App } from "../../src/App";
import type { Cart, DishMatch, Order, Preview, Profile } from "../../src/types";

export const profile: Profile = {
  username: "asha",
  diet: "veg",
  allergens: ["peanut"],
  city: "Pune",
  address: "FC Road",
  lat: 18.5,
  lng: 73.8,
  budget: 500,
};
export const emptyCart: Cart = {
  restaurants: [],
  total: 0,
  budget: 500,
  over_budget: false,
};
const line = { dish_id: "D1", name: "Masala Dosa", unit_price: 200, quantity: 1, line_total: 200 };
const dosaHouse = { restaurant_id: "R1", restaurant_name: "Dosa House", items: [line], total: 200 };
const chaatHub = {
  restaurant_id: "R2",
  restaurant_name: "Chaat Hub",
  items: [{ ...line, dish_id: "D2", name: "Bhel Puri" }],
  total: 200,
};
export const cartOfOne: Cart = { ...emptyCart, restaurants: [dosaHouse], total: 200 };
export const cartOfTwo: Cart = { ...emptyCart, restaurants: [dosaHouse, chaatHub], total: 400 };
export const dish: DishMatch = {
  id: "D1",
  restaurant_id: "R1",
  restaurant_name: "Dosa House",
  name: "Masala Dosa",
  veg_type: "veg",
  jain_friendly: false,
  spice_level: 3,
  allergens: [],
  price: 200,
  prep_minutes: 10,
  rating: 4.5,
  is_open: true,
  eta_minutes: 25,
};
export const preview: Preview = {
  confirmation_id: "first",
  expires_at: "2026-01-01T10:10:00Z",
  deliveries: [{ ...dosaHouse, distance_km: 2, eta_minutes: 25 }],
  total: 200,
  address: "FC Road",
  second_yes_for: [],
};
export const previewOfTwo: Preview = {
  ...preview,
  deliveries: [...preview.deliveries, { ...chaatHub, distance_km: 5, eta_minutes: 40 }],
  total: 400,
};
export const order: Order = {
  id: "o1",
  restaurant_name: "Dosa House",
  address: "FC Road",
  items: [line],
  total: 200,
  eta_minutes: 25,
  status: "PLACED",
  placed_at: "2026-01-01T10:00:00Z",
  events: [{ status: "PLACED", at: "2026-01-01T10:00:00Z" }],
};

export const json = (body: unknown, status = 200) => Response.json(body, { status });
export const refusal = (status: number, code: string, message: string, extra = {}) =>
  json({ error: { code, message, ...extra } }, status);

/** Genie's reply as the backend streams it. */
export const stream = (...events: [name: string, data: object][]) =>
  new Response(events.map(([name, data]) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`).join(""));
export const reply = (text: string, dishes: DishMatch[] = [], model = "openai/gpt-oss-120b") =>
  stream(["done", { reply: text, dishes, model }]);

export type Routes = Record<string, (body: unknown, query: URLSearchParams) => Response | Promise<Response>>;

/** Replaces fetch with a table of "METHOD /path" handlers and records the calls. */
export function fakeBackend(routes: Routes) {
  const calls: { route: string; query: URLSearchParams; body: unknown; token: string | null }[] = [];
  const all: Routes = {
    "GET /api/profile": () => json(profile),
    "GET /api/cart": () => json(emptyCart),
    "GET /api/dishes": () => json([dish]),
    "GET /api/restaurants": () => json([]),
    "GET /api/chat/models": () => json(["openai/gpt-oss-120b", "gpt-6-luna"]),
    ...routes,
  };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const { pathname, searchParams } = new URL(url);
    const route = `${init.method ?? "GET"} ${pathname}`;
    const body = typeof init.body === "string" ? JSON.parse(init.body) : init.body;
    calls.push({ route, query: searchParams, body, token: new Headers(init.headers).get("Authorization") });
    const handler = all[route];
    if (!handler) throw new Error(`No fake for ${route}`);
    return handler(body, searchParams);
  });
  return { calls, count: (route: string) => calls.filter((call) => call.route === route).length };
}

/** Opens the cart drawer from the header. */
export async function openCart(user: UserEvent) {
  await user.click(await screen.findByRole("button", { name: /^Cart/ }));
  return within(screen.getByRole("dialog", { name: "Cart" }));
}

/** Opens the menu behind the profile icon. */
export const openProfileMenu = (user: UserEvent) => user.click(screen.getByRole("button", { name: "Your account" }));

export function openApp(path = "/", token: string | null = "secret") {
  localStorage.clear();
  sessionStorage.clear();
  if (token) localStorage.setItem("twiggy.token", token);
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}
