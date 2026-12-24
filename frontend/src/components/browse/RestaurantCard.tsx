import { ClockIcon, MapPinIcon } from "@phosphor-icons/react";
import { Link } from "react-router";
import { cuisinePhoto } from "../../food";
import { formatPrice, plural } from "../../format";
import type { RestaurantMatch } from "../../types";
import { Rating } from "../DishCard";
import { FoodPhoto } from "../FoodPhoto";
import { muted } from "../ui";

export function RestaurantCard({ restaurant: r }: { restaurant: RestaurantMatch }) {
  return (
    <li className="group relative grid content-start gap-3">
      <FoodPhoto src={cuisinePhoto(r.cuisine, r.id)} className="aspect-4/3 rounded-xl" />
      <div className="grid gap-1">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-base leading-snug">
            <Link to={`/restaurants/${r.id}`} className="after:absolute after:inset-0">
              {r.name}
            </Link>
          </h2>
          <Rating value={r.rating} />
        </div>
        <p className={muted}>
          {r.cuisine} · from {formatPrice(r.price_from)}
        </p>
        <p className={`${muted} flex flex-wrap gap-x-3`}>
          <span className="flex items-center gap-1">
            <ClockIcon size={16} aria-hidden /> from {r.eta_minutes} min
          </span>
          <span className="flex items-center gap-1">
            <MapPinIcon size={16} aria-hidden /> {r.distance_km} km
          </span>
          <span>{plural(r.suitable_dishes, "dish", "dishes")} for you</span>
        </p>
      </div>
    </li>
  );
}
