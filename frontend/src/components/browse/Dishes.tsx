import { api } from "../../api";
import { pageOf, toFilters } from "../../search";
import { usePages } from "../../usePages";
import { DishCard } from "../DishCard";
import { Results } from "./Results";

export function Dishes({ params }: { params: URLSearchParams }) {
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
