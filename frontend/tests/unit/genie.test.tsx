import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { cartOfOne, dish, emptyCart, fakeBackend, json, openApp, refusal } from "./helpers";

const opener = () => screen.getByRole("link", { name: "Ask Genie" });
const log = () => within(screen.getByRole("log"));

test("a reply is shown, the whole conversation is sent, and the cart follows", async () => {
  const user = userEvent.setup();
  let replies = 0;
  const { calls } = fakeBackend({
    "GET /api/cart": () => json(replies ? cartOfOne : emptyCart),
    "POST /api/chat": () => json({ reply: `Reply ${++replies}` }),
  });
  openApp();
  await user.click(opener());
  await user.keyboard("One dosa please{Enter}"); // the message box already has the focus
  await log().findByText("Reply 1");
  await screen.findByRole("button", { name: "Cart 1 item" });
  await user.keyboard("And a vada{Enter}");
  await log().findByText("Reply 2");
  expect(calls.findLast((call) => call.route === "POST /api/chat")?.body).toEqual({
    messages: [
      { role: "user", content: "One dosa please" },
      { role: "assistant", content: "Reply 1" },
      { role: "user", content: "And a vada" },
    ],
  });
});

test("without a model behind it, Genie says so instead of making up an answer", async () => {
  const user = userEvent.setup();
  fakeBackend({ "POST /api/chat": () => json({ detail: "Not Found" }, 404) });
  openApp();
  await user.click(opener());
  await user.click(screen.getByRole("button", { name: "Something spicy under ₹300" }));
  await log().findByText(/isn't connected to an AI model yet/);
  log().getByText("Something spicy under ₹300");
});

test("a failed message can be sent again without typing it twice", async () => {
  const user = userEvent.setup();
  let healthy = false;
  const { calls } = fakeBackend({
    "POST /api/chat": () => (healthy ? json({ reply: "Here now" }) : refusal(503, "busy", "Genie is busy")),
  });
  openApp();
  await user.click(opener());
  await user.keyboard("Hello{Enter}");
  await log().findByText("Genie is busy");
  healthy = true;
  await user.click(log().getByRole("button", { name: "Try again" }));
  await log().findByText("Here now");
  expect(calls.findLast((call) => call.route === "POST /api/chat")?.body).toEqual({
    messages: [{ role: "user", content: "Hello" }],
  });
});

test("dishes in a reply are cards that go straight into the cart beside the chat", async () => {
  const user = userEvent.setup();
  const { calls } = fakeBackend({
    "POST /api/chat": () => json({ reply: "Try this", dishes: [dish], suggestions: ["Something milder"] }),
    "POST /api/cart/items": () => json(cartOfOne),
  });
  openApp("/genie");
  const cart = within(screen.getByRole("complementary", { name: "Your cart" }));
  await cart.findByText("Your cart is empty");
  await user.keyboard("Dosa{Enter}");
  const picks = within(await screen.findByRole("list", { name: "Genie's picks" }));
  await user.click(picks.getByRole("button", { name: "Add Masala Dosa" }));
  await cart.findByText("Masala Dosa");
  cart.getByRole("link", { name: "Review order" });

  await user.click(screen.getByRole("button", { name: "Something milder" }));
  await waitFor(() => expect(calls.filter((call) => call.route === "POST /api/chat")).toHaveLength(2));
  expect(calls.findLast((call) => call.route === "POST /api/chat")?.body).toEqual({
    messages: [
      { role: "user", content: "Dosa" },
      { role: "assistant", content: "Try this" },
      { role: "user", content: "Something milder" },
    ],
  });
});

test("the chat survives changing page, until a new chat is started", async () => {
  const user = userEvent.setup();
  fakeBackend({ "POST /api/chat": () => json({ reply: "Sure" }), "GET /api/orders": () => json([]) });
  openApp();
  await user.click(opener());
  expect(screen.queryByRole("link", { name: "Ask Genie" })).toBeNull();
  await user.keyboard("Hello{Enter}");
  await log().findByText("Sure");
  await user.click(screen.getByRole("link", { name: "Orders" }));
  await user.click(opener());
  log().getByText("Sure");
  await user.click(screen.getByRole("button", { name: "New chat" }));
  expect(log().queryByText("Sure")).toBeNull();
});
