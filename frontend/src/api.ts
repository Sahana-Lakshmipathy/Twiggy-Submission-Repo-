import type {
  Cart,
  ChatMessage,
  DishMatch,
  GenieEvent,
  Menu,
  Order,
  Preview,
  Profile,
  ProfileInput,
  RestaurantMatch,
} from "./types";
import { serverEvents } from "./serverEvents";

const BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8001";

/** A refusal from the backend. `code` is stable; `details` holds extras such as a new confirmation id. */
export class ApiError extends Error {
  status: number;
  code: string;
  details: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let token: string | null = null;
let onUnauthorised = () => {};

/** The auth provider owns the token; this module only attaches it to requests. */
export function setSession(value: string | null, whenRejected: () => void) {
  token = value;
  onUnauthorised = whenRejected;
}

export async function send(path: string, init: RequestInit = {}): Promise<Response> {
  const sentToken = token;
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (typeof init.body === "string") headers.set("Content-Type", "application/json");
  let response: Response;
  try {
    response = await fetch(BASE_URL + path, { ...init, headers });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ApiError(0, "offline", "Can't reach Twiggy. Check your connection and try again.");
  }
  if (response.ok) return response;
  // Ignore a late refusal of a token the user has already logged out of.
  if (response.status === 401 && sentToken && sentToken === token) onUnauthorised();
  throw await readError(response);
}

async function readError(response: Response): Promise<ApiError> {
  const body = await response.json().catch(() => null);
  if (body?.error) {
    const { code, message, ...details } = body.error;
    return new ApiError(response.status, code, message, details);
  }
  if (Array.isArray(body?.detail)) {
    const problems = body.detail.map((d: { loc: string[]; msg: string }) => `${d.loc.at(-1)}: ${d.msg}`);
    return new ApiError(response.status, "invalid", problems.join(". "));
  }
  return new ApiError(response.status, "unexpected", "Something went wrong on our side. Try again.");
}

async function call<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await send(path, { method, body: body === undefined ? undefined : JSON.stringify(body), signal });
  return response.status === 204 ? (undefined as T) : response.json();
}

interface Token {
  access_token: string;
}

export const api = {
  signup: (username: string, email: string, password: string) =>
    call<Token>("POST", "/api/auth/signup", { username, email, password }),
  login: (username: string, password: string) => call<Token>("POST", "/api/auth/login", { username, password }),
  logout: () => call<void>("POST", "/api/auth/logout"),

  profile: (signal?: AbortSignal) => call<Profile>("GET", "/api/profile", undefined, signal),
  saveProfile: (profile: ProfileInput) => call<Profile>("PUT", "/api/profile", profile),

  restaurants: (filters: URLSearchParams, signal?: AbortSignal) =>
    call<RestaurantMatch[]>("GET", `/api/restaurants?${filters}`, undefined, signal),
  dishes: (filters: URLSearchParams, signal?: AbortSignal) =>
    call<DishMatch[]>("GET", `/api/dishes?${filters}`, undefined, signal),
  menu: (restaurantId: string, signal?: AbortSignal) =>
    call<Menu>(
      "GET",
      `/api/restaurants/${encodeURIComponent(restaurantId)}/menu?include_blocked=true`,
      undefined,
      signal,
    ),

  chatModels: (signal?: AbortSignal) => call<string[]>("GET", "/api/chat/models", undefined, signal),

  /** The words in a recording. */
  transcribe: async (audio: Blob, signal: AbortSignal): Promise<{ text: string }> =>
    (await send("/api/transcribe", { method: "POST", body: audio, signal })).json(),

  cart: (signal?: AbortSignal) => call<Cart>("GET", "/api/cart", undefined, signal),
  addItem: (dishId: string) => call<Cart>("POST", "/api/cart/items", { dish_id: dishId, quantity: 1 }),
  setQuantity: (dishId: string, quantity: number) => call<Cart>("PATCH", `/api/cart/items/${dishId}`, { quantity }),
  removeItem: (dishId: string) => call<Cart>("DELETE", `/api/cart/items/${dishId}`),
  clearCart: () => call<Cart>("DELETE", "/api/cart"),

  preview: (signal?: AbortSignal) => call<Preview>("POST", "/api/orders/preview", undefined, signal),
  placeOrder: (confirmationId: string) => call<Order[]>("POST", "/api/orders", { confirmation_id: confirmationId }),
  orders: (signal?: AbortSignal) => call<Order[]>("GET", "/api/orders", undefined, signal),
  cancelOrder: (id: string) => call<Order>("POST", `/api/orders/${id}/cancel`),
};

const REMEMBERED_MESSAGES = 9; // odd, so it starts with something the user said

/** The latest part of the conversation in, Genie's reply out, bit by bit. Without a model the backend picks one. */
export async function* chat(conversation: ChatMessage[], model?: string): AsyncGenerator<GenieEvent> {
  const messages = conversation.slice(-REMEMBERED_MESSAGES).map(({ role, content, dishes, preview }) => ({
    role,
    content,
    dish_ids: dishes?.length ? dishes.map((dish) => dish.id) : undefined, // so "add it" can be understood
    confirmation_id: preview?.confirmation_id, // what a "yes" is for
  }));
  const response = await send("/api/chat", { method: "POST", body: JSON.stringify({ messages, model }) });
  for await (const { name, data } of serverEvents<GenieEvent["data"]>(response)) yield { name, data } as GenieEvent;
}
