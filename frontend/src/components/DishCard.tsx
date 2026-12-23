import { Clock, Flame, Plus, Star } from "lucide-react";
import { Link } from "react-router";
import { useCart } from "../cart";
import { dishPhoto } from "../food";
import { cartItems, formatPrice } from "../format";
import { ALLERGENS, type Dish } from "../types";
import { FoodPhoto } from "./FoodPhoto";
import { Stepper } from "./Stepper";

const VEG_LABELS = { veg: "Vegetarian", egg: "Contains egg", nonveg: "Non-vegetarian" };

interface Props {
  dish: Dish;
  /** Shown when the card is outside its restaurant's menu. */
  restaurantName?: string;
  etaMinutes?: number;
  /** Why the dish can't be ordered; empty when it can. */
  blockedBy?: string[];
}

export function DishCard({ dish, restaurantName, etaMinutes, blockedBy = [] }: Props) {
  const isBlocked = blockedBy.length > 0;
  return (
    <li className={isBlocked ? "card blocked" : "card"}>
      <FoodPhoto src={dishPhoto(dish.name)} />
      <div className="card-body">
        <div className="card-title">
          <h2>{dish.name}</h2>
          <span className={`veg-mark ${dish.veg_type}`} role="img" aria-label={VEG_LABELS[dish.veg_type]} />
        </div>
        {restaurantName && <Link to={`/restaurants/${dish.restaurant_id}`}>{restaurantName}</Link>}
        <p className="facts">
          <span>
            <Star aria-label="Rated" /> {dish.rating.toFixed(1)}
          </span>
          {etaMinutes !== undefined && (
            <span>
              <Clock aria-label="Arrives in" /> {etaMinutes} min
            </span>
          )}
          <span>
            <Flame aria-hidden /> {dish.spice_level > 0 ? `Spice ${dish.spice_level}/5` : "Not spicy"}
          </span>
          {dish.jain_friendly && <span>Jain friendly</span>}
        </p>
        {dish.allergens.length > 0 && (
          <p className="muted">Contains {dish.allergens.map((a) => ALLERGENS[a].toLowerCase()).join(", ")}</p>
        )}
        <div className="card-foot">
          <span className="amount">{formatPrice(dish.price)}</span>
          {isBlocked ? <span className="blocked-by">{blockedBy.join(", ")}</span> : <AddButton dish={dish} />}
        </div>
      </div>
    </li>
  );
}

function AddButton({ dish }: { dish: Dish }) {
  const { cart, add, isPending } = useCart();
  const line = cart && cartItems(cart).find((item) => item.dish_id === dish.id);
  if (line) return <Stepper dishId={dish.id} name={dish.name} quantity={line.quantity} />;
  const pending = isPending(dish.id);
  return (
    <button type="button" disabled={pending} aria-label={`Add ${dish.name}`} onClick={() => void add(dish.id)}>
      <Plus aria-hidden /> {pending ? "Adding…" : "Add"}
    </button>
  );
}
