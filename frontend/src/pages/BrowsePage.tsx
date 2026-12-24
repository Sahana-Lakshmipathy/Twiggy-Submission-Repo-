import { CaretDownIcon, ClockIcon, MagnifyingGlassIcon, MapPinIcon } from "@phosphor-icons/react";
import { type FormEvent, type ReactNode, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { api } from "../api";
import { useAuth } from "../auth";
import { DishCard, Rating } from "../components/DishCard";
import { EmptyState } from "../components/EmptyState";
import { FoodPhoto } from "../components/FoodPhoto";
import { LoadState } from "../components/LoadState";
import { MoreOnScroll } from "../components/MoreOnScroll";
import { button, cardGrid, link, muted } from "../components/ui";
import { cuisinePhoto } from "../food";
import { formatPrice, plural } from "../format";
import { ALLERGENS, CUISINES, DIETS, type Profile, type RestaurantMatch } from "../types";
import { PAGE_SIZE, type Pages, usePages } from "../usePages";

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
      <header className="grid grid-cols-1 gap-5">
        <div className="grid gap-2">
          {profile.data && <p className="font-semibold wrap-anywhere text-brand">Hi {profile.data.username}</p>}
          <h1 className="sm:text-4xl">What are you hungry for?</h1>
          {profile.data && <ProfileSummary profile={profile.data} />}
        </div>
        <SearchBox key={params.get("q")} initial={params.get("q") ?? ""} onSearch={(q) => set("q", q)} />
      </header>
      <Cuisines chosen={params.get("cuisine")} onChoose={(cuisine) => set("cuisine", cuisine)} />
      <div className="grid grid-cols-2 items-center gap-2 border-t border-line pt-6 sm:flex sm:flex-wrap">
        <div
          className="flex gap-1 rounded-lg bg-sunken p-1 max-sm:col-span-2 sm:me-auto"
          role="group"
          aria-label="Show"
        >
          <Tab label="Dishes" chosen={!showRestaurants} onClick={() => set("show", "")} />
          <Tab label="Restaurants" chosen={showRestaurants} onClick={() => set("show", "restaurants")} />
        </div>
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

function Tab({ label, chosen, onClick }: { label: string; chosen: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={chosen}
      className="h-9 flex-1 rounded-md px-4 text-sm font-medium text-muted hover:text-ink aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-sm"
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function ProfileSummary({ profile }: { profile: Profile }) {
  const avoiding = profile.allergens.map((a) => ALLERGENS[a].toLowerCase()).join(", ");
  return (
    <p className="text-muted">
      {DIETS[profile.diet]} food in {profile.city}
      {avoiding && `, nothing with ${avoiding}`}.{" "}
      <Link to="/profile" className={link}>
        Change
      </Link>
    </p>
  );
}

function Cuisines({ chosen, onChoose }: { chosen: string | null; onChoose: (cuisine: string) => void }) {
  return (
    <div
      className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
      role="group"
      aria-label="Cuisine"
    >
      {CUISINES.map((cuisine) => {
        const isChosen = cuisine === chosen;
        return (
          <button
            key={cuisine}
            type="button"
            aria-pressed={isChosen}
            className="flex h-12 shrink-0 items-center gap-2.5 rounded-full border border-line ps-1.5 pe-5 text-sm font-medium transition-colors hover:bg-sunken aria-pressed:border-brand aria-pressed:bg-brand-soft aria-pressed:text-brand"
            onClick={() => onChoose(isChosen ? "" : cuisine)}
          >
            <FoodPhoto src={cuisinePhoto(cuisine)} className="size-9 rounded-full" eager />
            {cuisine}
          </button>
        );
      })}
    </div>
  );
}

function SearchBox({ initial, onSearch }: { initial: string; onSearch: (query: string) => void }) {
  const [text, setText] = useState(initial);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSearch(text.trim());
  };
  return (
    <form
      role="search"
      className="flex h-14 max-w-2xl items-center gap-3 rounded-xl border border-field bg-surface ps-4 pe-1.5 focus-within:border-brand focus-within:ring-1 focus-within:ring-brand"
      onSubmit={submit}
    >
      <MagnifyingGlassIcon className="shrink-0 text-muted" aria-hidden />
      <input
        type="search"
        className="h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted"
        aria-label="Search by name"
        placeholder="Dosa, paneer biryani, chaat"
        value={text}
        maxLength={100}
        onChange={(e) => setText(e.target.value)}
      />
      <button type="submit" className={button.primary}>
        Search
      </button>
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
    <label
      className={`relative flex h-11 items-center rounded-lg border ps-3 text-sm max-sm:last:even:col-span-2 ${value ? "border-brand bg-brand-soft" : "border-line hover:bg-sunken"}`}
    >
      <span className="text-muted">{label}</span>
      <select
        value={value ?? ""}
        className="h-full min-w-0 flex-1 field-sizing-content appearance-none rounded-lg bg-transparent ps-2 pe-8 font-medium"
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{any}</option>
        {children.map(([option, text]) => (
          <option key={option} value={option} className="bg-surface">
            {text}
          </option>
        ))}
      </select>
      <CaretDownIcon size={14} className="pointer-events-none absolute end-3 text-muted" aria-hidden />
    </label>
  );
}

/** Translates the page's URL into the backend's filters. */
export function toFilters(params: URLSearchParams, forRestaurants: boolean): URLSearchParams {
  const filters = new URLSearchParams({ limit: String(PAGE_SIZE) });
  for (const name of ["q", "cuisine", "max_price", "max_eta", "min_rating", "sort"]) {
    const value = params.get(name);
    if (value) filters.set(name, value);
  }
  if (!forRestaurants && params.get("spice") === "mild") filters.set("max_spice", "2");
  if (!forRestaurants && params.get("spice") === "hot") filters.set("min_spice", "4");
  return filters;
}

/** The filters for one page of results. */
function pageOf(filters: URLSearchParams, offset: number): URLSearchParams {
  const page = new URLSearchParams(filters);
  if (offset > 0) page.set("offset", String(offset));
  return page;
}

function Dishes({ params }: { params: URLSearchParams }) {
  const filters = toFilters(params, false);
  const dishes = usePages(`dishes?${filters}`, (offset, signal) => api.dishes(pageOf(filters, offset), signal));
  return (
    <Results of={dishes} noun="dishes">
      {(dish) => (
        <DishCard key={dish.id} dish={dish} restaurantName={dish.restaurant_name} etaMinutes={dish.eta_minutes} />
      )}
    </Results>
  );
}

function Restaurants({ params }: { params: URLSearchParams }) {
  const filters = toFilters(params, true);
  const restaurants = usePages(`restaurants?${filters}`, (offset, signal) =>
    api.restaurants(pageOf(filters, offset), signal),
  );
  return (
    <Results of={restaurants} noun="restaurants">
      {(restaurant) => <RestaurantCard key={restaurant.id} restaurant={restaurant} />}
    </Results>
  );
}

function Results<T>({ of, noun, children }: { of: Pages<T>; noun: string; children: (item: T) => ReactNode }) {
  return (
    <LoadState of={of} label={`Finding ${noun}`}>
      {(found) =>
        found.length === 0 ? (
          <NothingFound />
        ) : (
          <>
            <ul className={`${cardGrid} stagger`} aria-label={noun}>
              {found.map(children)}
            </ul>
            <MoreOnScroll of={of} noun={noun} />
          </>
        )
      }
    </LoadState>
  );
}

function RestaurantCard({ restaurant: r }: { restaurant: RestaurantMatch }) {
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

function NothingFound() {
  return (
    <EmptyState
      Icon={MagnifyingGlassIcon}
      title="Nothing fits all of that"
      text="Try fewer filters or a shorter search."
    >
      <Link to="/" className={button.secondary}>
        Start over
      </Link>
    </EmptyState>
  );
}
