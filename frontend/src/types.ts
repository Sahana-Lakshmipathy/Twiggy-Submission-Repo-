/** Shapes returned by the backend; see backend/app/<module>/schemas.py. */

export const DIETS = { veg: "Vegetarian", jain: "Jain", eggetarian: "Eggetarian", nonveg: "Non-vegetarian" } as const;
export const ALLERGENS = {
  dairy: "Dairy",
  egg: "Egg",
  gluten: "Gluten",
  peanut: "Peanut",
  shellfish: "Shellfish",
  soy: "Soy",
  tree_nut: "Tree nuts",
} as const;
export const CITIES = ["Bengaluru", "Chennai", "Delhi", "Hyderabad", "Mumbai", "Pune"];
export const CUISINES = [
  "Biryani",
  "Chinese",
  "Desserts",
  "Healthy",
  "North Indian",
  "Seafood",
  "South Indian",
  "Street Food",
];

export type Diet = keyof typeof DIETS;
export type Allergen = keyof typeof ALLERGENS;

export interface Profile {
  username: string;
  diet: Diet;
  allergens: Allergen[];
  city: string;
  address: string;
  lat: number;
  lng: number;
  budget: number | null;
}

/** What the user can change. Without coordinates or an address, the backend uses the city centre. */
export type ProfileInput = Omit<Profile, "username" | "address" | "lat" | "lng"> & {
  address: string | null;
  lat: number | null;
  lng: number | null;
};

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

export interface RestaurantMatch extends Restaurant {
  distance_km: number;
  eta_minutes: number;
  price_from: number;
  suitable_dishes: number;
}

export interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: Allergen[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export interface DishMatch extends Dish {
  restaurant_name: string;
  is_open: boolean;
  eta_minutes: number;
}

export interface Menu {
  restaurant: Restaurant;
  /** Whether it delivers to the user's address. */
  in_range: boolean;
  dishes: (Dish & { blocked_by: string[] })[];
}

export interface CartLine {
  dish_id: string;
  name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

/** The part of a cart that one restaurant cooks. */
export interface RestaurantLines {
  restaurant_id: string;
  restaurant_name: string;
  items: CartLine[];
  total: number;
}

export interface Cart {
  restaurants: RestaurantLines[];
  total: number;
  budget: number | null;
  over_budget: boolean;
}

/** One restaurant's part of the cart. Placing it makes one order. */
export interface Delivery extends RestaurantLines {
  distance_km: number;
  eta_minutes: number;
}

export interface Preview {
  confirmation_id: string;
  expires_at: string;
  deliveries: Delivery[];
  total: number;
  address: string;
  second_yes_for: string[];
}

export type UnavailableCode = "out_of_range" | "restaurant_closed" | "dish_blocked";

/** A dish in the cart that can't be ordered any more. */
export interface CartProblem {
  dish_id: string;
  code: UnavailableCode;
  message: string;
}

/** One lookup Genie made: which tool, what it asked for, and the outcome in a few words. */
export interface ToolCall {
  name: string;
  /** What the tool does, such as "Searching dishes". */
  label: string;
  arguments: Record<string, unknown>;
  summary: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  /** Shown as cards, with the backend's own names and prices. */
  dishes?: DishMatch[];
  /** The order Genie is asking a yes for. */
  preview?: Preview | null;
  /** Orders Genie placed, looked up or cancelled, followed live. */
  orders?: Order[];
  /** What it looked up, for Genie's messages. */
  tool_calls?: ToolCall[];
  /** The model that wrote it, for Genie's messages. */
  model?: string;
}

/** One step of a reply: what Genie is doing, a finished lookup, a piece of text, and then the whole reply or a failure. */
export type GenieEvent =
  | { name: "status" | "text"; data: { text: string } }
  | { name: "tool"; data: ToolCall }
  | { name: "done"; data: { reply: string } & Omit<ChatMessage, "role" | "content"> }
  | { name: "error"; data: { code: string; message: string } };

export type Status = "PLACED" | "ACCEPTED" | "PREPARING" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED";

export interface Order {
  id: string;
  restaurant_name: string;
  address: string;
  items: CartLine[];
  total: number;
  eta_minutes: number;
  status: Status;
  placed_at: string;
  events: { status: Status; at: string }[];
}
