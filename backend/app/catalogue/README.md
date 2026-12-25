# Catalogue

Restaurants, menus and dish search. Every result is filtered for the logged-in user.

| Route | Input | Output |
| --- | --- | --- |
| `GET /api/restaurants` | `q`, `cuisine`, `veg`, `max_price`, `min_rating`, `max_eta`, `open_only`, `sort`, `limit`, `offset` | restaurants with `distance_km`, `eta_minutes`, `price_from`, `suitable_dishes` |
| `GET /api/restaurants/{id}/menu` | `include_blocked` | the restaurant, `in_range`, and its dishes with `blocked_by` |
| `GET /api/dishes` | the filters above plus `min_spice`, `max_spice`, `restaurant_id` | dishes with `restaurant_name`, `is_open`, `eta_minutes` |

`sort` is `rating` (default), `price` or `eta`. `limit` is 1 to 50. `offset` skips that
many results, so a client can load the list page by page.

## Business logic

- `q` finds dishes, restaurants and cuisines (`words.py`). Dish search looks for a dish called that, then for a restaurant
  or cuisine called that, then for a mix such as "dosa from Royal Point". Restaurant search lists those with that name or
  cuisine and those that serve it.
- Words such as "food" and "near me" are ignored, plurals are understood, and a misspelt word becomes the closest one in
  the catalogue ("biriyani", "chineese").
- Search covers the user's city, within 20 km of their address.
- A restaurant is listed only when it has a dish that fits the user's diet, allergens and filters. Its ETA is that of
  its fastest such dish.
- A menu hides dishes the user cannot order. `include_blocked=true` shows them with the reason.
- `min_rating` means the restaurant's rating in restaurant search and the dish's rating in dish search.
- `sanitise.py` runs while seeding. It drops the first sentence that reads like an instruction to an assistant and
  everything after it, so injected text never reaches the database.

## Errors

`404 not_found`, and 422 for an unknown or out-of-range filter
