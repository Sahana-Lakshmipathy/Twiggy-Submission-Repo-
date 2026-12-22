import { useState } from "react";
import { useParams } from "react-router";
import { api } from "../api";
import { DishRow } from "../components/DishRow";
import { LoadState } from "../components/LoadState";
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
            <h1>{restaurant.name}</h1>
            <p className="lede">{restaurant.description}</p>
            <p className="muted">
              {restaurant.cuisine} · ★ {restaurant.rating.toFixed(1)} · Open {restaurant.open_hours}
            </p>
            {!restaurant.is_open && <p className="warning">Closed right now and not taking orders.</p>}
            {blocked > 0 && (
              <label className="choice">
                <input type="checkbox" checked={showBlocked} onChange={(e) => setShowBlocked(e.target.checked)} />
                Show {blocked} that don't fit your profile
              </label>
            )}
            {shown.length === 0 && <p className="empty">Nothing on this menu fits your profile.</p>}
            <ul className="rows" aria-label="Menu">
              {shown.map((dish) => (
                <DishRow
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
