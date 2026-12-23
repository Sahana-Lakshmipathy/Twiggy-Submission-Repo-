import { ArrowLeftIcon, ClockIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { api } from "../api";
import { DishCard, Rating } from "../components/DishCard";
import { FoodPhoto } from "../components/FoodPhoto";
import { LoadState } from "../components/LoadState";
import { Unavailable } from "../components/Unavailable";
import { muted } from "../components/ui";
import { cuisinePhoto } from "../food";
import { useLoad } from "../useLoad";

export function MenuPage() {
  const id = useParams().id!;
  const menu = useLoad(`menu/${id}`, (signal) => api.menu(id, signal));
  const [showBlocked, setShowBlocked] = useState(false);

  return (
    <LoadState of={menu} label="Opening the menu">
      {({ restaurant, in_range, dishes }) => {
        const unavailable = !restaurant.is_open ? "closed" : !in_range ? "too far away" : undefined;
        const blocked = dishes.filter((dish) => dish.blocked_by.length > 0).length;
        const shown = dishes.filter((dish) => showBlocked || dish.blocked_by.length === 0);
        return (
          <>
            <Link
              to="/?show=restaurants"
              className={`${muted} flex items-center gap-2 justify-self-start hover:text-ink`}
            >
              <ArrowLeftIcon size={16} aria-hidden /> All restaurants
            </Link>
            <header className="flex flex-col-reverse gap-6 border-b border-line pb-8 sm:flex-row sm:items-center">
              <div className="grid flex-1 gap-3">
                <h1>{restaurant.name}</h1>
                <p className="max-w-prose text-muted">{restaurant.description}</p>
                <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <Rating value={restaurant.rating} />
                  <span>{restaurant.cuisine}</span>
                  <span className="flex items-center gap-1.5">
                    <ClockIcon size={16} aria-hidden /> Open {restaurant.open_hours}
                  </span>
                </p>
              </div>
              <FoodPhoto
                src={cuisinePhoto(restaurant.cuisine, restaurant.id)}
                className="h-40 rounded-xl sm:h-44 sm:w-72"
                eager
              />
            </header>
            {unavailable && (
              <Unavailable
                code={restaurant.is_open ? "out_of_range" : "restaurant_closed"}
                restaurantName={restaurant.name}
              />
            )}
            {blocked > 0 && (
              <label className="flex items-center gap-2 justify-self-start text-sm">
                <input type="checkbox" checked={showBlocked} onChange={(e) => setShowBlocked(e.target.checked)} />
                Show {blocked} that don't fit your profile
              </label>
            )}
            {shown.length === 0 && <p className={muted}>Nothing on this menu fits your profile.</p>}
            <ul className="stagger grid gap-x-12 lg:grid-cols-2" aria-label="Menu">
              {shown.map((dish) => (
                <DishCard
                  key={dish.id}
                  row
                  dish={dish}
                  blockedBy={unavailable && dish.blocked_by.length === 0 ? [unavailable] : dish.blocked_by}
                />
              ))}
            </ul>
          </>
        );
      }}
    </LoadState>
  );
}
