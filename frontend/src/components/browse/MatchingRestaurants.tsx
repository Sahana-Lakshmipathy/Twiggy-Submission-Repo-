import { Link } from "react-router";
import { api } from "../../api";
import { cuisinePhoto } from "../../food";
import { toFilters } from "../../search";
import type { RestaurantMatch } from "../../types";
import { useLoad } from "../../useLoad";
import { Rating } from "../DishCard";
import { FoodPhoto } from "../FoodPhoto";
import { link, muted } from "../ui";

const SHOWN = 4;

/** The best restaurants for a search, with a heading for the dishes that follow. Shows nothing when there are none. */
export function MatchingRestaurants({ params, onSeeAll }: { params: URLSearchParams; onSeeAll: () => void }) {
  const filters = toFilters(params, true);
  filters.set("limit", String(SHOWN + 1)); // one extra tells whether there are more
  const { data: found = [] } = useLoad(`matching?${filters}`, (signal) => api.restaurants(filters, signal));
  if (found.length === 0) return null;
  return (
    <>
      <section className="grid grid-cols-1 gap-3" aria-labelledby="matching-restaurants">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="matching-restaurants">Restaurants</h2>
          {found.length > SHOWN && (
            <button type="button" className={`${link} text-sm`} onClick={onSeeAll}>
              See all
            </button>
          )}
        </div>
        <ul className="-mx-4 flex animate-fade gap-3 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:px-0 lg:grid lg:grid-cols-4">
          {found.slice(0, SHOWN).map((restaurant) => (
            <Row key={restaurant.id} restaurant={restaurant} />
          ))}
        </ul>
      </section>
      <h2>Dishes</h2>
    </>
  );
}

function Row({ restaurant: r }: { restaurant: RestaurantMatch }) {
  return (
    <li className="w-64 shrink-0 lg:w-auto lg:min-w-0">
      <Link
        to={`/restaurants/${r.id}`}
        className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2 pe-3 transition-colors hover:bg-sunken"
      >
        <FoodPhoto src={cuisinePhoto(r.cuisine, r.id)} className="size-14 shrink-0 rounded-lg" />
        <span className="grid min-w-0 flex-1">
          <span className="flex justify-between gap-2">
            <span className="truncate font-semibold">{r.name}</span>
            <Rating value={r.rating} />
          </span>
          <span className={`${muted} truncate`}>
            {r.cuisine} · {r.eta_minutes} min
          </span>
        </span>
      </Link>
    </li>
  );
}
