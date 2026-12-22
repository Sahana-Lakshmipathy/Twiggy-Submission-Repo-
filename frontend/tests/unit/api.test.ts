import { beforeEach, expect, test, vi } from "vitest";
import { ApiError, api, setSession } from "../../src/api";
import { orderUpdates } from "../../src/tracking";
import { fakeBackend, json, order, refusal } from "./helpers";

beforeEach(() => setSession(null, () => {}));

test("business errors keep their code and extra details", async () => {
  fakeBackend({ "POST /api/orders": () => refusal(409, "cart_changed", "Preview again", { total: 5 }) });
  const error = await api.placeOrder("x").catch((e) => e);
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ status: 409, code: "cart_changed", message: "Preview again", details: { total: 5 } });
});

test("validation errors name the field", async () => {
  fakeBackend({
    "POST /api/auth/login": () => json({ detail: [{ loc: ["body", "username"], msg: "too short" }] }, 422),
  });
  await expect(api.login("a", "b")).rejects.toThrow("username: too short");
});

test("a broken connection and a broken server read as plain sentences", async () => {
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
  await expect(api.cart()).rejects.toThrow("Can't reach Twiggy");
  vi.stubGlobal("fetch", async () => new Response("<html>", { status: 502 }));
  await expect(api.cart()).rejects.toThrow("Something went wrong");
});

test("the token is sent, and only a refusal of the current one ends the session", async () => {
  const rejected = vi.fn();
  const { calls } = fakeBackend({ "GET /api/cart": () => refusal(401, "unauthenticated", "Expired") });
  setSession("abc", rejected);
  await api.cart().catch(() => {});
  expect(calls[0]?.token).toBe("Bearer abc");
  expect(rejected).toHaveBeenCalledOnce();

  const late = api.cart().catch(() => {});
  setSession("newer", rejected);
  await late;
  expect(rejected).toHaveBeenCalledOnce();
});

test("order updates survive being split anywhere, and keep-alives are skipped", async () => {
  const delivered = { ...order, status: "DELIVERED", address: "MG Road, घर" };
  const text = `event: status\ndata: ${JSON.stringify(order)}\n\n: keep-alive\n\nevent: status\ndata: ${JSON.stringify(delivered)}\n\n`;
  const bytes = new TextEncoder().encode(text);
  for (const size of [1, 7, bytes.length]) {
    const body = new ReadableStream({
      start(controller) {
        for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size));
        controller.close();
      },
    });
    vi.stubGlobal("fetch", async () => new Response(body));
    const seen = [];
    for await (const update of orderUpdates("o1", new AbortController().signal)) seen.push(update);
    expect(seen).toEqual([order, delivered]);
  }
});
