import { Clock, Star } from "lucide-react";
import { useState } from "react";
import { useParams } from "react-router";
import { api } from "../api";
import { DishCard } from "../components/DishCard";
import { FoodPhoto } from "../components/FoodPhoto";
import { LoadState } from "../components/LoadState";
import { cuisinePhoto } from "../food";
import { useLoad } from "../useLoad";

export function MenuPage() {
  const id = useParams().id!;
  const menu = useLoad(`menu/${id}`, (signal) => api.menu(id, signal));
  const [showBlocked, setShowBlocked] = useState(false);

  return (
    <LoadState of={menu} label="Opening the menu">
      {({ restaurant, dishes }) => {
        const blocked = dishes.filter((dish) => dish.blocked_by.length > 0).length;
        const shown = dishes.filter((dish) => showBlocked || dish.blocked_by.length === 0);
        return (
          <>
            <header className="hero">
              <div>
                <h1>{restaurant.name}</h1>
                <p>{restaurant.description}</p>
                <p className="facts">
                  <span>{restaurant.cuisine}</span>
                  <span>
                    <Star aria-label="Rated" /> {restaurant.rating.toFixed(1)}
                  </span>
                  <span>
                    <Clock aria-hidden /> Open {restaurant.open_hours}
                  </span>
                </p>
              </div>
              <FoodPhoto src={cuisinePhoto(restaurant.cuisine, restaurant.id)} eager />
            </header>
            {!restaurant.is_open && <p className="warning">Closed right now and not taking orders.</p>}
            {blocked > 0 && (
              <label className="choice">
                <input type="checkbox" checked={showBlocked} onChange={(e) => setShowBlocked(e.target.checked)} />
                Show {blocked} that don't fit your profile
              </label>
            )}
            {shown.length === 0 && <p className="empty">Nothing on this menu fits your profile.</p>}
            <ul className="cards" aria-label="Menu">
              {shown.map((dish) => (
                <DishCard
                  key={dish.id}
                  dish={dish}
                  blockedBy={restaurant.is_open || dish.blocked_by.length > 0 ? dish.blocked_by : ["closed"]}
                />
              ))}
            </ul>
          </>
        );
      }}
    </LoadState>
  );
}
