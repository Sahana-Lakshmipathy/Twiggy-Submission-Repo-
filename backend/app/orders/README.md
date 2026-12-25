# Orders

Preview, place, track and cancel.

| Route | Input | Output |
| --- | --- | --- |
| `POST /api/orders/preview` | the cart; optional `max_total` and `avoid_allergens` for this order | the quote with its `deliveries`, `confirmation_id`, `expires_at`, `second_yes_for` |
| `POST /api/orders` | `confirmation_id` | 201, a list of orders, one per restaurant |
| `GET /api/orders` | `limit` | the user's orders, newest first |
| `GET /api/orders/{id}` | | the order with its status history |
| `POST /api/orders/{id}/cancel` | | the cancelled order |
| `GET /api/orders/{id}/events` | | server-sent `status` events until the order is final or `TWIGGY_TRACKING_SECONDS` pass; then connect again |

## Placing an order

1. Preview runs every cart rule again, saves the exact quote and returns its id.
2. Placing needs that id. It must belong to the user, be unused and be under 10 minutes old.
3. The quote is worked out again and must equal the saved one. A changed cart, price, address or budget voids it.
4. If `second_yes_for` is not empty, the first attempt returns `409 second_confirmation_required` with a new id.
   Only that new id places the order, so the user is really asked twice.
5. One yes covers the whole cart, and the ₹2,000 and budget rules look at its full total. Each restaurant's part then
   becomes its own order with its own delivery time, so it is tracked and cancelled separately.
6. The cart row is locked throughout, so a double click orders once.

The id lives in the database and not in the prompt, so a model that skips the preview has nothing to send.

## Lifecycle

`PLACED`, `ACCEPTED` (2 min), `PREPARING` (5 min), `OUT_FOR_DELIVERY` (prep time), `DELIVERED` (ETA)

- The simulator has no background job. Reading an order records the steps that are due, with the time each happened.
- `TWIGGY_SIMULATOR_SPEED` is simulated minutes per real minute. At the default of 5, a 30 minute order takes 6.
- An order can be cancelled until the kitchen starts `PREPARING`.

## Errors

`404 not_found`, `409 cart_empty`, `409 over_limit`, `409 cart_changed`, `409 confirmation_invalid`, `409 confirmation_used`,
`409 confirmation_expired`, `409 second_confirmation_required`, `409 too_late_to_cancel`, and the cart errors.
A cart error here also has `problems`: the `dish_id`, `code` and `message` of every dish that can't be ordered.
