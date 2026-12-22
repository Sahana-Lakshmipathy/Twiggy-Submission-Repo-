import { Link } from "react-router";
import { useCart } from "../cart";
import { formatPrice } from "../format";
import { ALLERGENS, type Dish } from "../types";
import { Stepper } from "./Stepper";

const VEG_LABELS = { veg: "Vegetarian", egg: "Contains egg", nonveg: "Non-vegetarian" };

interface Props {
  dish: Dish;
  /** Shown when the row is outside its restaurant's menu. */
  restaurantName?: string;
  etaMinutes?: number;
  /** Why the dish can't be ordered; empty when it can. */
  blockedBy?: string[];
}

export function DishRow({ dish, restaurantName, etaMinutes, blockedBy = [] }: Props) {
  const facts = [
    etaMinutes !== undefined && `${etaMinutes} min`,
    `★ ${dish.rating.toFixed(1)}`,
    dish.spice_level > 0 ? `Spice ${dish.spice_level}/5` : "Not spicy",
    dish.jain_friendly && "Jain friendly",
  ].filter(Boolean);

  return (
    <li className={blockedBy.length > 0 ? "row blocked" : "row"}>
      <span className={`veg-mark ${dish.veg_type}`} role="img" aria-label={VEG_LABELS[dish.veg_type]} />
      <div className="row-text">
        <h3>{dish.name}</h3>
        {restaurantName && <Link to={`/restaurants/${dish.restaurant_id}`}>{restaurantName}</Link>}
        <p className="muted">{facts.join(" · ")}</p>
        {dish.allergens.length > 0 && (
          <p className="muted">Contains {dish.allergens.map((a) => ALLERGENS[a].toLowerCase()).join(", ")}</p>
        )}
      </div>
      <span className="amount">{formatPrice(dish.price)}</span>
      <div className="row-action">
        {blockedBy.length > 0 ? <span className="blocked-by">{blockedBy.join(", ")}</span> : <AddButton dish={dish} />}
      </div>
    </li>
  );
}

function AddButton({ dish }: { dish: Dish }) {
  const { cart, add, isPending } = useCart();
  const line = cart?.items.find((item) => item.dish_id === dish.id);
  if (line) return <Stepper dishId={dish.id} name={dish.name} quantity={line.quantity} />;
  const pending = isPending(dish.id);
  return (
    <button type="button" disabled={pending} aria-label={`Add ${dish.name}`} onClick={() => void add(dish.id)}>
      {pending ? "Adding…" : "Add"}
    </button>
  );
}
