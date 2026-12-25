import type { Cart, Status } from "./types";

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const time = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export const formatPrice = (amount: number) => rupees.format(amount);
export const formatTime = (iso: string) => time.format(new Date(iso));
export const formatDay = (iso: string) => day.format(new Date(iso));

export const STATUS_LABELS: Record<Status, string> = {
  PLACED: "Order placed",
  ACCEPTED: "Accepted by the restaurant",
  PREPARING: "Being cooked",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export const isFinal = (status: Status) => status === "DELIVERED" || status === "CANCELLED";
export const canCancel = (status: Status) => status === "PLACED" || status === "ACCEPTED";
export const cartItems = (cart: Cart) => cart.restaurants.flatMap((restaurant) => restaurant.items);
export const countItems = (items: { quantity: number }[]) => items.reduce((sum, item) => sum + item.quantity, 0);
export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

const MODEL_NAMES: Record<string, string> = {
  "openai/gpt-oss-120b": "GPT-OSS 120B",
  "openai/gpt-oss-20b": "GPT-OSS 20B",
  "qwen/qwen3.8-27b": "Qwen 3.8",
  "gemini-3.8-flash": "Gemini 3.8 Flash",
  "gpt-6-luna": "GPT-6 Luna",
  "gpt-4.1-mini": "GPT-4.1 mini",
};

/** A model's everyday name; one we don't know is shown without its maker. */
export const modelName = (id: string) => MODEL_NAMES[id] ?? id.split("/").at(-1)!;
