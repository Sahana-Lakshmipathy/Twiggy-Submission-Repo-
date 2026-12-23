import { ClockIcon, PepperIcon, PlusIcon, StarIcon } from "@phosphor-icons/react";
import { Link } from "react-router";
import { useCart } from "../cart";
import { dishPhoto } from "../food";
import { cartItems, formatPrice } from "../format";
import { ALLERGENS, type Dish } from "../types";
import { FoodPhoto } from "./FoodPhoto";
import { Stepper } from "./Stepper";
import { amount, button, muted } from "./ui";

interface Props {
  dish: Dish;
  /** Shown when the card is outside its restaurant's menu. */
  restaurantName?: string;
  etaMinutes?: number;
  /** Why the dish can't be ordered; empty when it can. */
  blockedBy?: string[];
  /** A small photo beside the text, for long menus. */
  row?: boolean;
}

export function DishCard({ dish, restaurantName, etaMinutes, blockedBy = [], row = false }: Props) {
  const isBlocked = blockedBy.length > 0;
  const fade = isBlocked ? "opacity-50 grayscale" : "";
  return (
    <li
      data-blocked={isBlocked}
      className={`group flex gap-4 ${row ? "flex-row-reverse border-b border-line py-5" : "flex-col"}`}
    >
      <FoodPhoto
        src={dishPhoto(dish.name)}
        className={`rounded-xl ${row ? "size-28 sm:size-32" : "aspect-4/3"} ${fade}`}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-start gap-2">
          <VegMark type={dish.veg_type} />
          <h2 className="flex-1 text-base leading-snug">{dish.name}</h2>
          <Rating value={dish.rating} />
        </div>
        {restaurantName && (
          <Link to={`/restaurants/${dish.restaurant_id}`} className={`${muted} self-start hover:underline`}>
            {restaurantName}
          </Link>
        )}
        <p className={`${muted} flex flex-wrap gap-x-3`}>
          {etaMinutes !== undefined && (
            <span className="flex items-center gap-1">
              <ClockIcon size={16} aria-label="Arrives in" /> {etaMinutes} min
            </span>
          )}
          <span className="flex items-center gap-1">
            <PepperIcon size={16} aria-hidden />
            {dish.spice_level > 0 ? `Spice ${dish.spice_level}/5` : "Not spicy"}
          </span>
          {dish.jain_friendly && <span>Jain friendly</span>}
        </p>
        {dish.allergens.length > 0 && (
          <p className={muted}>Contains {dish.allergens.map((a) => ALLERGENS[a].toLowerCase()).join(", ")}</p>
        )}
        <div className="mt-auto flex min-h-13 items-end justify-between gap-3">
          <span className={`${amount} self-center`}>{formatPrice(dish.price)}</span>
          {isBlocked ? (
            <span className="self-center text-sm text-danger">{blockedBy.join(", ")}</span>
          ) : (
            <AddButton dish={dish} />
          )}
        </div>
      </div>
    </li>
  );
}

export function Rating({ value }: { value: number }) {
  return (
    <span className="flex items-center gap-1 text-sm font-semibold tabular-nums">
      <StarIcon size={14} weight="fill" className="text-star" aria-label="Rated" /> {value.toFixed(1)}
    </span>
  );
}

const VEG_MARKS = {
  veg: { label: "Vegetarian", colour: "text-veg", shape: "rounded-full" },
  egg: { label: "Contains egg", colour: "text-egg", shape: "rounded-full" },
  nonveg: { label: "Non-vegetarian", colour: "text-nonveg", shape: "[clip-path:polygon(50%_0,100%_100%,0_100%)]" },
};

/** The veg, egg and non-veg marks printed on food packs in India. */
function VegMark({ type }: { type: Dish["veg_type"] }) {
  const { label, colour, shape } = VEG_MARKS[type];
  return (
    <span
      role="img"
      aria-label={label}
      className={`mt-0.75 grid size-4 shrink-0 place-items-center rounded-xs border-[1.5px] border-current ${colour}`}
    >
      <span className={`size-1.75 bg-current ${shape}`} />
    </span>
  );
}

function AddButton({ dish }: { dish: Dish }) {
  const { cart, add, isPending } = useCart();
  const line = cart && cartItems(cart).find((item) => item.dish_id === dish.id);
  if (line) return <Stepper dishId={dish.id} name={dish.name} quantity={line.quantity} />;
  const pending = isPending(dish.id);
  return (
    <button
      type="button"
      className={button.small}
      disabled={pending}
      aria-label={`Add ${dish.name}`}
      onClick={() => void add(dish.id)}
    >
      <PlusIcon size={16} weight="bold" aria-hidden /> {pending ? "Adding…" : "Add"}
    </button>
  );
}
