import { formatPrice } from "../../format";
import type { Search } from "../../search";
import { Filter } from "./Filter";

const PRICES = [150, 200, 300, 500];
const ETAS = [30, 45, 60];
const RATINGS = [3.5, 4, 4.5];
const SPICES = { mild: "Mild", hot: "Hot" };

/** Switches between dishes and restaurants, and narrows or sorts them. */
export function Filters({ search: { params, forRestaurants, set } }: { search: Search }) {
  return (
    <div className="grid grid-cols-2 items-center gap-2 border-t border-line pt-6 sm:flex sm:flex-wrap">
      <div className="flex gap-1 rounded-lg bg-sunken p-1 max-sm:col-span-2 sm:me-auto" role="group" aria-label="Show">
        <Tab label="Dishes" chosen={!forRestaurants} onClick={() => set("show", "")} />
        <Tab label="Restaurants" chosen={forRestaurants} onClick={() => set("show", "restaurants")} />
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
      {!forRestaurants && (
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
