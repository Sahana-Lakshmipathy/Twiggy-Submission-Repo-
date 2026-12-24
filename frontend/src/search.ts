import { useSearchParams } from "react-router";
import { PAGE_SIZE } from "./usePages";

export interface Search {
  params: URLSearchParams;
  forRestaurants: boolean;
  /** An empty value removes the setting. */
  set: (name: string, value: string) => void;
}

/** Search state lives in the URL, so back, reload and sharing work. */
export function useSearch(): Search {
  const [params, setParams] = useSearchParams();
  const set = (name: string, value: string) =>
    setParams((current) => {
      if (value) current.set(name, value);
      else current.delete(name);
      return current;
    });
  return { params, forRestaurants: params.get("show") === "restaurants", set };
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
export function pageOf(filters: URLSearchParams, offset: number): URLSearchParams {
  const page = new URLSearchParams(filters);
  if (offset > 0) page.set("offset", String(offset));
  return page;
}
