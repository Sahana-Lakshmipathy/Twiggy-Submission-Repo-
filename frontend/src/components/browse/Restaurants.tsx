import { api } from "../../api";
import { pageOf, toFilters } from "../../search";
import { usePages } from "../../usePages";
import { RestaurantCard } from "./RestaurantCard";
import { Results } from "./Results";

export function Restaurants({ params }: { params: URLSearchParams }) {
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
