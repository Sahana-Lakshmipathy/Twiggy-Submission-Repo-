import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import {
  cartOfOne,
  dish,
  emptyCart,
  fakeBackend,
  json,
  openApp,
  order,
  preview,
  refusal,
  reply,
  stream,
} from "./helpers";

const opener = () => screen.getByRole("link", { name: "Ask Genie" });
const log = () => within(screen.getByRole("log"));

test("a reply is shown and the whole conversation is sent", async () => {
  const user = userEvent.setup();
  let replies = 0;
  const { calls } = fakeBackend({
    "POST /api/chat": () => reply(`Reply ${++replies}`),
  });
  openApp();
  await user.click(opener());
  await user.keyboard("One dosa please{Enter}"); // the message box already has the focus
  await log().findByText("Reply 1");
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

test("the reply shows each step and appears as it is written", async () => {
  const user = userEvent.setup();
  const { readable, writable } = new TransformStream<Uint8Array>();
  const writer = writable.getWriter();
  const send = (name: string, data: object) =>
    writer.write(new TextEncoder().encode(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`));
  fakeBackend({ "POST /api/chat": () => new Response(readable) });
  openApp("/genie");
  await user.keyboard("Dosa{Enter}");
  await log().findByText("Genie is thinking");
  void send("status", { text: "Searching dishes" });
  await log().findByText("Searching dishes");
  void send("text", { text: "Masala " });
  void send("text", { text: "Dosa is" });
  await log().findByText("Masala Dosa is");
  void send("done", { reply: "Masala Dosa is hot", dishes: [dish] });
  await log().findByText("Masala Dosa is hot");
  await screen.findByRole("list", { name: "Genie's picks" });
  expect(log().queryByText("Masala Dosa is")).toBeNull();
});

test("tool calls show while Genie works and stay with the reply", async () => {
  const user = userEvent.setup();
  const { readable, writable } = new TransformStream<Uint8Array>();
  const writer = writable.getWriter();
  const send = (name: string, data: object) =>
    writer.write(new TextEncoder().encode(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`));
  fakeBackend({ "POST /api/chat": () => new Response(readable) });
  openApp("/genie");
  await user.keyboard("Dosa{Enter}");
  const call = {
    name: "search_dishes",
    label: "Searching dishes",
    arguments: { names: ["Dosa", "Idli"], max_price: 300 },
    summary: "6 dishes found",
  };
  void send("tool", call);
  const tools = within(await log().findByRole("list", { name: "Tools used" }));
  tools.getByText("search_dishes");
  tools.getByText("names: Dosa, Idli · max_price: ₹300");
  void send("done", { reply: "Here you go", dishes: [], tool_calls: [call] });
  await log().findByText("Here you go");
  log().getByRole("list", { name: "Tools used" }); // one list, not the live one as well
  const result = log().getByText("6 dishes found");
  expect(result.closest("details")!.open).toBe(false);
  await user.click(log().getByText("Searching dishes"));
  expect(result.closest("details")!.open).toBe(true);
});

test.each([
  [
    "is busy",
    () => stream(["error", { code: "genie_busy", message: "Try again in a minute" }]),
    "Try again in a minute",
  ],
  ["is cut off", () => stream(["text", { text: "Half a" }]), "Genie was cut off. Try again."],
  ["has no model", () => refusal(503, "genie_offline", "Genie isn't connected"), "Genie isn't connected"],
])("when Genie %s, the chat says so and keeps the question", async (_, answer, message) => {
  const user = userEvent.setup();
  fakeBackend({ "POST /api/chat": answer });
  openApp("/genie");
  await user.click(screen.getByRole("button", { name: "Something spicy under ₹300" }));
  await log().findByText(message);
  log().getByText("Something spicy under ₹300");
  expect(log().queryByText("Half a")).toBeNull();
});

test("a long chat sends only its latest messages", async () => {
  const user = userEvent.setup();
  let replies = 0;
  const { calls } = fakeBackend({ "POST /api/chat": () => reply(`Reply ${++replies}`) });
  openApp("/genie");
  for (let i = 1; i <= 6; i++) {
    await user.keyboard(`Question ${i}{Enter}`);
    await log().findByText(`Reply ${i}`);
  }
  const { messages } = calls.at(-1)!.body as { messages: { content: string }[] };
  expect(messages).toHaveLength(9);
  expect(messages[0]!.content).toBe("Question 2");
});

test("a failed message can be sent again without typing it twice", async () => {
  const user = userEvent.setup();
  let healthy = false;
  const { calls } = fakeBackend({
    "POST /api/chat": () => (healthy ? reply("Here now") : refusal(503, "busy", "Genie is busy")),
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
  fakeBackend({
    "POST /api/chat": () => reply("Try this", [dish]),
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
});

test("a dish Genie adds shows up in the cart, and its cards are remembered for the next question", async () => {
  const user = userEvent.setup();
  let asked = 0;
  const call = { name: "add_to_cart", label: "Adding to your cart", arguments: {}, summary: "1 x Masala Dosa" };
  const { calls } = fakeBackend({
    "GET /api/cart": () =>
      json(asked > 1 ? cartOfOne : { restaurants: [], total: 0, budget: null, over_budget: false }),
    "POST /api/chat": () => {
      if (++asked === 1) return reply("Try this", [dish]);
      return stream(["done", { reply: "Added it", dishes: [], tool_calls: [call], model: "fake" }]);
    },
  });
  openApp("/genie");
  const cart = within(screen.getByRole("complementary", { name: "Your cart" }));
  await cart.findByText("Your cart is empty");
  await user.keyboard("Dosa{Enter}");
  await log().findByText("Try this");
  await user.keyboard("Add it{Enter}");
  await cart.findByText("Masala Dosa");
  log().getByText("1 x Masala Dosa");
  const { messages } = calls.findLast(({ route }) => route === "POST /api/chat")!.body as { messages: object[] };
  expect(messages[1]).toEqual({ role: "assistant", content: "Try this", dish_ids: [dish.id] });
});

test("a preview is answered with its button, and the order is then followed in the chat", async () => {
  const user = userEvent.setup();
  let asked = 0;
  const call = { name: "place_order", label: "Placing your order", arguments: {}, summary: "₹200 ordered" };
  const { calls } = fakeBackend({
    "GET /api/cart": () => json(asked > 1 ? emptyCart : cartOfOne),
    "GET /api/orders/o1/events": () => stream(["status", { ...order, status: "PREPARING" }]),
    "POST /api/chat": () => {
      if (++asked === 1) return stream(["done", { reply: "Shall I place the order?", preview, orders: [] }]);
      return stream(["done", { reply: "It is on its way.", preview: null, orders: [order], tool_calls: [call] }]);
    },
  });
  openApp("/genie");
  await user.keyboard("Order it{Enter}");
  const card = within(await log().findByRole("region", { name: "Your order" }));
  card.getByText("Arrives in about 25 min");
  card.getByText("Deliver to FC Road");
  await user.click(card.getByRole("button", { name: "Yes, order for ₹200" }));
  await log().findByText("It is on its way.");
  expect(card.queryByRole("button")).toBeNull(); // an old preview can't be answered any more
  const { messages } = calls.findLast(({ route }) => route === "POST /api/chat")!.body as { messages: object[] };
  expect(messages.slice(1)).toEqual([
    { role: "assistant", content: "Shall I place the order?", confirmation_id: "first" },
    { role: "user", content: "Yes, place the order" },
  ]);
  const placed = within(log().getByRole("region", { name: "Order from Dosa House" }));
  await placed.findByRole("heading", { name: "Being cooked" });
  await within(screen.getByRole("complementary", { name: "Your cart" })).findByText("Your cart is empty");
});

test("the chat survives changing page, until a new chat is started", async () => {
  const user = userEvent.setup();
  fakeBackend({ "POST /api/chat": () => reply("Sure"), "GET /api/orders": () => json([]) });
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

test("a chosen model is asked for, stays chosen in a new chat, and signs its reply", async () => {
  const user = userEvent.setup();
  const { calls } = fakeBackend({ "POST /api/chat": () => reply("Sure", [], "gpt-6-luna") });
  openApp("/genie");
  const asked = () => (calls.findLast((call) => call.route === "POST /api/chat")!.body as { model?: string }).model;
  const picker = await screen.findByRole("combobox", { name: "Model" });
  await user.selectOptions(picker, "GPT-6 Luna");
  await user.type(screen.getByLabelText("Message Genie"), "Hello{Enter}");
  await log().findByText("Answered by GPT-6 Luna");
  expect(asked()).toBe("gpt-6-luna");
  await user.click(screen.getByRole("button", { name: "New chat" }));
  expect((picker as HTMLSelectElement).value).toBe("gpt-6-luna");
  await user.selectOptions(picker, "Auto");
  await user.type(screen.getByLabelText("Message Genie"), "Hello{Enter}");
  await log().findByText("Answered by GPT-6 Luna");
  expect(asked()).toBeUndefined();
});

test("with one model or none there is nothing to pick", async () => {
  const { count } = fakeBackend({ "GET /api/chat/models": () => json([]) });
  openApp("/genie");
  await waitFor(() => expect(count("GET /api/chat/models")).toBe(1));
  expect(screen.queryByRole("combobox", { name: "Model" })).toBeNull();
});
