# Cart

One cart per user, holding dishes from any number of restaurants.

| Route | Input | Output |
| --- | --- | --- |
| `GET /api/cart` | | the cart |
| `POST /api/cart/items` | `dish_id`, `quantity` (default 1) | the cart |
| `PATCH /api/cart/items/{dish_id}` | `quantity` | the cart |
| `DELETE /api/cart/items/{dish_id}` | | the cart |
| `DELETE /api/cart` | | the empty cart |

The cart is `restaurants`, `total`, `budget` and `over_budget`. Each entry in `restaurants` has a `restaurant_id`,
`restaurant_name`, `items` and its own `total`.

## Business logic

- A dish is added only if its restaurant is open and within range, and the dish passes the guardrails.
- Adding a dish again increases its quantity, up to 20.
- Prices are read from the catalogue each time and never taken from the client.
- Each change locks the user's cart row, so two requests at once cannot lose an update.

## Errors

`404 not_found`, `409 restaurant_closed`, `422 dish_blocked`, `422 out_of_range`, `422 too_many`
