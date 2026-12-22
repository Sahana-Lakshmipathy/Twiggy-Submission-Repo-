import { type FormEvent, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { api } from "../api";
import { useAuth } from "../auth";
import { DishRow } from "../components/DishRow";
import { LoadState } from "../components/LoadState";
import { formatPrice, plural } from "../format";
import { ALLERGENS, CUISINES, DIETS, type Profile, type RestaurantMatch } from "../types";
import { useLoad } from "../useLoad";

const PRICES = [150, 200, 300, 500];
const ETAS = [30, 45, 60];
const RATINGS = [3.5, 4, 4.5];
const SPICES = { mild: "Mild", hot: "Hot" };

/** Search state lives in the URL, so back, reload and sharing work. */
export function BrowsePage() {
  const { profile } = useAuth();
  const [params, setParams] = useSearchParams();
  const showRestaurants = params.get("show") === "restaurants";

  const set = (name: string, value: string) =>
    setParams((current) => {
      if (value) current.set(name, value);
      else current.delete(name);
      return current;
    });

  return (
    <>
      <h1>What are you hungry for?</h1>
      {profile.data && <ProfileSummary profile={profile.data} />}
      <SearchBox key={params.get("q")} initial={params.get("q") ?? ""} onSearch={(q) => set("q", q)} />
      <div className="filters">
        <div className="switch" role="group" aria-label="Show">
          <button type="button" aria-pressed={!showRestaurants} onClick={() => set("show", "")}>
            Dishes
          </button>
          <button type="button" aria-pressed={showRestaurants} onClick={() => set("show", "restaurants")}>
            Restaurants
          </button>
        </div>
        <Filter label="Cuisine" value={params.get("cuisine")} onChange={(v) => set("cuisine", v)}>
          {CUISINES.map((c) => [c, c])}
        </Filter>
        <Filter label="Price" value={params.get("max_price")} onChange={(v) => set("max_price", v)}>
          {PRICES.map((p) => [String(p), `Up to ${formatPrice(p)}`])}
        </Filter>
        <Filter label="Arrives" value={params.get("max_eta")} onChange={(v) => set("max_eta", v)}>
          {ETAS.map((m) => [String(m), `Within ${m} min`])}
        </Filter>
        <Filter label="Rating" value={params.get("min_rating")} onChange={(v) => set("min_rating", v)}>
          {RATINGS.map((r) => [String(r), `${r} and up`])}
        </Filter>
        {!showRestaurants && (
          <Filter label="Spice" value={params.get("spice")} onChange={(v) => set("spice", v)}>
            {Object.entries(SPICES)}
          </Filter>
        )}
        <Filter label="Sort" any="Best rated" value={params.get("sort")} onChange={(v) => set("sort", v)}>
          {[
            ["price", "Cheapest"],
            ["eta", "Fastest"],
          ]}
        </Filter>
      </div>
      {showRestaurants ? <Restaurants params={params} /> : <Dishes params={params} />}
    </>
  );
}

function ProfileSummary({ profile }: { profile: Profile }) {
  const avoiding = profile.allergens.map((a) => ALLERGENS[a].toLowerCase()).join(", ");
  return (
    <p className="lede">
      {DIETS[profile.diet]} food in {profile.city}
      {avoiding && `, nothing with ${avoiding}`}. <Link to="/profile">Change</Link>
    </p>
  );
}

function SearchBox({ initial, onSearch }: { initial: string; onSearch: (query: string) => void }) {
  const [text, setText] = useState(initial);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSearch(text.trim());
  };
  return (
    <form role="search" className="search" onSubmit={submit}>
      <input
        type="search"
        aria-label="Search by name"
        placeholder="Dosa, paneer biryani, chaat"
        value={text}
        maxLength={100}
        onChange={(e) => setText(e.target.value)}
      />
      <button type="submit">Search</button>
    </form>
  );
}

interface FilterProps {
  label: string;
  value: string | null;
  any?: string;
  onChange: (value: string) => void;
  children: string[][];
}

function Filter({ label, value, any = "Any", onChange, children }: FilterProps) {
  return (
    <label className="filter">
      {label}
      <select value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
        <option value="">{any}</option>
        {children.map(([option, text]) => (
          <option key={option} value={option}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Translates the page's URL into the backend's filters. */
export function toFilters(params: URLSearchParams, forRestaurants: boolean): URLSearchParams {
  const filters = new URLSearchParams({ limit: "30" });
  for (const name of ["q", "cuisine", "max_price", "max_eta", "min_rating", "sort"]) {
    const value = params.get(name);
    if (value) filters.set(name, value);
  }
  if (!forRestaurants && params.get("spice") === "mild") filters.set("max_spice", "2");
  if (!forRestaurants && params.get("spice") === "hot") filters.set("min_spice", "4");
  return filters;
}

function Dishes({ params }: { params: URLSearchParams }) {
  const filters = toFilters(params, false);
  const dishes = useLoad(`dishes?${filters}`, (signal) => api.dishes(filters, signal));
  return (
    <LoadState of={dishes} label="Finding dishes">
      {(found) =>
        found.length === 0 ? (
          <NothingFound />
        ) : (
          <ul className="rows" aria-label="Dishes">
            {found.map((dish) => (
              <DishRow key={dish.id} dish={dish} restaurantName={dish.restaurant_name} etaMinutes={dish.eta_minutes} />
            ))}
          </ul>
        )
      }
    </LoadState>
  );
}

function Restaurants({ params }: { params: URLSearchParams }) {
  const filters = toFilters(params, true);
  const restaurants = useLoad(`restaurants?${filters}`, (signal) => api.restaurants(filters, signal));
  return (
    <LoadState of={restaurants} label="Finding restaurants">
      {(found) =>
        found.length === 0 ? (
          <NothingFound />
        ) : (
          <ul className="rows" aria-label="Restaurants">
            {found.map((restaurant) => (
              <RestaurantRow key={restaurant.id} restaurant={restaurant} />
            ))}
          </ul>
        )
      }
    </LoadState>
  );
}

function RestaurantRow({ restaurant: r }: { restaurant: RestaurantMatch }) {
  return (
    <li className="row restaurant">
      <div className="row-text">
        <h3>
          <Link to={`/restaurants/${r.id}`}>{r.name}</Link>
        </h3>
        <p className="muted">
          {r.cuisine} · ★ {r.rating.toFixed(1)} · from {r.eta_minutes} min · {r.distance_km} km
        </p>
        <p className="muted">{plural(r.suitable_dishes, "dish", "dishes")} for you</p>
      </div>
      <span className="amount">from {formatPrice(r.price_from)}</span>
    </li>
  );
}

function NothingFound() {
  return (
    <p className="empty">
      Nothing fits all of that. Try fewer filters or a shorter search, or <Link to="/">start over</Link>.
    </p>
  );
}
