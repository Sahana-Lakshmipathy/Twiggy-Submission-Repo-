# Backend: Twiggy Commerce API

FastAPI on Python 3.14, with Postgres. It owns the accounts, catalogue, carts, orders, delivery simulator, the Genie chat
and speech to text. Every rule lives here, so the web app, the MCP server and Genie cannot skip one.

**Contents:** [Set up](#set-up) · [Conventions](#conventions) · [API reference](#api-reference) · [Errors](#errors) ·
[Rules](#rules) · [Code](#code) · [Database](#database) · [Settings](#settings) · [Tests](#tests) ·
[Known limits](#known-limits)

## Set up

You need Python 3.14 and a Postgres database, such as a free one on [Neon](https://neon.com). Run every command from `backend/`.

```bash
python -m venv ../.venv
../.venv/Scripts/python -m pip install -r requirements-dev.txt
cp .env.example .env          # set DATABASE_URL, and GROQ_API_KEY for the chat
../.venv/Scripts/python -m app.seed
../.venv/Scripts/python -m uvicorn app.main:app --reload --port 8001
```

- The seed creates a schema called `twiggy`, loads `data/` into it and touches nothing else. It is safe to run again.
- Interactive API docs open at `http://localhost:8001/docs`.
- `requirements.txt` is what the app needs. `requirements-dev.txt` adds the tests.
- To run it on AWS Lambda, follow [deploy](deploy/README.md).

## Conventions

| Topic | Rule |
| --- | --- |
| Address | `http://localhost:8001` in the examples |
| Login | `Authorization: Bearer <token>`. A token lasts 24 hours |
| Identity | the user always comes from the token. No route accepts a user id |
| Format | JSON in and out. Money is whole rupees, times are ISO 8601 in UTC |
| Streams | `/api/chat` and `/api/orders/{id}/events` send server-sent events |
| Rate limits | per client address and minute, counted in Postgres |

The Login column below says what a route needs: **none**, a **token**, or a token and a saved **profile**.

## API reference

| Route | Login | Purpose |
| --- | --- | --- |
| [`GET /health`](#health) | none | is it running |
| [`POST /api/auth/signup`](#accounts) | none | create an account |
| [`POST /api/auth/login`](#accounts) | none | get a token |
| [`POST /api/auth/logout`](#accounts) | token | end a token |
| [`POST /api/eval/token`](#accounts) | none | get a ready-made test user |
| [`GET /api/profile`](#profile) | profile | read diet, allergies, address, budget |
| [`PUT /api/profile`](#profile) | token | save them |
| [`GET /api/restaurants`](#catalogue) | profile | search restaurants |
| [`GET /api/restaurants/{id}/menu`](#catalogue) | profile | read one menu |
| [`GET /api/dishes`](#catalogue) | profile | search dishes |
| [`GET /api/dishes/left-out`](#catalogue) | profile | why a search found nothing |
| [`GET /api/cart`](#cart) | profile | see the cart |
| [`POST /api/cart/items`](#cart) | profile | add a dish |
| [`PATCH /api/cart/items/{dish_id}`](#cart) | profile | set its quantity |
| [`DELETE /api/cart/items/{dish_id}`](#cart) | profile | remove it |
| [`DELETE /api/cart`](#cart) | profile | empty the cart |
| [`POST /api/orders/preview`](#orders) | profile | price the cart, get a confirmation id |
| [`POST /api/orders`](#orders) | profile | place the previewed order |
| [`GET /api/orders`](#orders) | profile | list orders |
| [`GET /api/orders/{order_id}`](#orders) | profile | track one order |
| [`POST /api/orders/{order_id}/cancel`](#orders) | profile | cancel it |
| [`GET /api/orders/{order_id}/events`](#orders) | profile | follow it live |
| [`GET /api/chat/models`](#genie) | profile | list the AI models |
| [`POST /api/chat`](#genie) | profile | talk to Genie |
| [`POST /api/transcribe`](#speech) | profile | turn a recording into text |

### Health

**`GET /health`** answers `{"status": "ok"}` without touching the database.

### Accounts

**`POST /api/auth/signup`** creates the user, an empty cart and a first token in one transaction. 10 a minute.

```json
{"username": "asha", "email": "asha@example.com", "password": "at least 8 characters"}
```

| Field | Rule |
| --- | --- |
| `username` | 3 to 32 letters, digits or `_`; stored in lower case |
| `email` | valid form; stored in lower case. No message is sent to check it |
| `password` | 8 to 128 characters; stored as an Argon2id hash |

Returns 201 `{"access_token", "token_type": "bearer", "expires_at"}`. Errors: `username_taken`, `email_taken`.

**`POST /api/auth/login`** takes `username` and `password`, and returns the same as signup. An unknown name and a wrong password
give the same error in the same time, so names can't be guessed. 10 a minute. Error: `invalid_credentials`.

**`POST /api/auth/logout`** deletes the token it was called with. Returns 204.

**`POST /api/eval/token`** makes a new user with this profile, for tests. 120 a minute. The user has no password, so nobody can
log in as them. `TWIGGY_EVAL_TOKENS_ENABLED=false` turns the route into a 404.

```bash
curl -X POST localhost:8001/api/eval/token -H "Content-Type: application/json" \
  -d '{"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}'
# {"token": "..."}
```

### Profile

**`GET /api/profile`** returns the fields below and the `username`. A new account answers 409 `profile_needed` until its first save.

**`PUT /api/profile`** saves the whole profile and returns it.

| Field | Rule |
| --- | --- |
| `diet` | `veg`, `jain`, `eggetarian` or `nonveg` |
| `allergens` | any of `dairy`, `egg`, `gluten`, `peanut`, `shellfish`, `soy`, `tree_nut`. Common names such as `milk` and `nuts` are understood. An unknown one is refused, because the app could not guard against it |
| `city` | Bengaluru, Chennai, Delhi, Hyderabad, Mumbai or Pune |
| `address` | optional, up to 200 characters |
| `lat`, `lng` | optional, both or neither. Without them, delivery goes to the city centre |
| `budget` | optional, 1 to 100,000 rupees per order |

### Catalogue

Results always fit the user's diet and allergies, are in their city and are within 20 km of their address.

**`GET /api/restaurants`** and **`GET /api/dishes`** take these query parameters. All are optional, and an unknown one is a 422.

| Parameter | Meaning |
| --- | --- |
| `q` | a dish, restaurant or cuisine in the user's words. Plurals and misspellings are understood |
| `cuisine` | Biryani, Chinese, Desserts, Healthy, North Indian, Seafood, South Indian or Street Food |
| `veg`, `jain` | `true` for a stricter diet than the profile's |
| `avoid_allergens` | more allergens to avoid; repeat it for several |
| `max_price` | for one dish |
| `min_spice`, `max_spice` | 0 to 5 |
| `min_rating` | 0 to 5, the restaurant's or the dish's |
| `max_eta` | minutes, cooking plus travel |
| `open_only` | default `true` |
| `sort` | `rating` (default), `price` or `eta`; restaurants also `distance` |
| `limit`, `offset` | 1 to 50 (default 10), and how many to skip |
| `dishes_each` | restaurants only: return 0 to 5 of each one's best dishes |
| `names`, `restaurant_id` | dishes only: any of up to 12 names, or one restaurant's dishes |

- A restaurant has `id`, `name`, `city`, `cuisine`, `description`, `rating`, `open_hours`, `is_open`, `price_band`,
  `distance_km`, `eta_minutes`, `price_from`, `suitable_dishes` and `dishes`.
- A dish has `id`, `restaurant_id`, `restaurant_name`, `name`, `veg_type`, `jain_friendly`, `spice_level`, `allergens`, `price`,
  `prep_minutes`, `rating`, `is_open` and `eta_minutes`.

**`GET /api/restaurants/{id}/menu`** returns `restaurant`, `in_range` and `dishes`. `include_blocked=true` also lists the dishes this
user can't order, with the reasons in `blocked_by`. Error: `not_found`.

**`GET /api/dishes/left-out`** takes the dish parameters. For a search that found nothing it returns each dish that was asked for
with the reason, so the user gets an explanation instead of an empty page.

### Cart

One cart per user, with dishes from any number of restaurants. Every route returns the whole cart:

```json
{
  "restaurants": [{
    "restaurant_id": "R001", "restaurant_name": "Chaat Hub 1", "total": 286,
    "items": [{"dish_id": "D0020", "name": "Masala Dosa (Combo)", "unit_price": 286, "quantity": 1, "line_total": 286}]
  }],
  "total": 286, "budget": 500, "over_budget": false
}
```

| Route | Input | What it does |
| --- | --- | --- |
| `GET /api/cart` | | reads it, with current prices |
| `POST /api/cart/items` | `{"dish_id": "D0020", "quantity": 1}` | adds to what is there, up to 20 of a dish |
| `PATCH /api/cart/items/{dish_id}` | `{"quantity": 2}` | sets the quantity, 1 to 20 |
| `DELETE /api/cart/items/{dish_id}` | | removes the dish |
| `DELETE /api/cart` | | empties the cart |

Adding fails with `not_found`, `restaurant_closed`, `out_of_range`, `dish_blocked` or `too_many`. The cart's row is locked during a
change, so two requests at once can't lose an update.

### Orders

**`POST /api/orders/preview`** checks every rule again, saves the exact quote and returns it. It orders nothing. The body is optional and
sets limits for this order only: `{"max_total": 300, "avoid_allergens": ["peanut"]}`.

| Field | Meaning |
| --- | --- |
| `deliveries` | one per restaurant: its items, `total`, `distance_km`, `prep_minutes`, `eta_minutes` |
| `total`, `address` | for the whole cart |
| `second_yes_for` | why the user must confirm twice; usually empty |
| `confirmation_id`, `expires_at` | needed to place the order; valid for 10 minutes, once |

Errors: `cart_empty`, `over_limit` and the cart's errors, with every dish that can't be ordered in `problems`.

**`POST /api/orders`** takes `{"confirmation_id": "..."}`, places one order per restaurant, empties the cart and returns 201 with the list
of orders. It works out the quote again, and refuses if anything differs from the saved one.
Errors: `confirmation_invalid`, `confirmation_used`, `confirmation_expired`, `cart_changed`, and `second_confirmation_required`, which
carries a new `confirmation_id` to use after the second yes.

**`GET /api/orders`** returns the newest orders first. `limit` is 1 to 50, default 20.

**`GET /api/orders/{order_id}`** returns `id`, `restaurant_id`, `restaurant_name`, `address`, `items`, `total`, `eta_minutes`, `status`,
`placed_at` and `events`, the time of each status so far.

**`POST /api/orders/{order_id}/cancel`** cancels while the status is `PLACED` or `ACCEPTED`. Error: `too_late_to_cancel`.

**`GET /api/orders/{order_id}/events`** streams a `status` event with the whole order at the start and at each change. It ends when the order is
delivered or cancelled, or after `TWIGGY_TRACKING_SECONDS`; the client then connects again.

| Status | Starts after |
| --- | --- |
| `PLACED` | at once |
| `ACCEPTED` | 2 minutes |
| `PREPARING` | 5 minutes |
| `OUT_FOR_DELIVERY` | the cooking time |
| `DELIVERED` | the ETA: cooking time plus the distance at 20 km/h |

These are simulated minutes. Five of them pass in one real minute, so a 30 minute order takes 6.

### Genie

**`GET /api/chat/models`** returns the model names in the order they are tried.

**`POST /api/chat`** answers the last message as a stream. 20 a minute.

```json
{
  "messages": [
    {"role": "user", "content": "Something spicy under 300"},
    {"role": "assistant", "content": "Pav Bhaji is spicy and costs ₹114.", "dish_ids": ["D0123"]},
    {"role": "user", "content": "Add it"}
  ],
  "model": null
}
```

| Field | Rule |
| --- | --- |
| `messages` | 1 to 12, oldest first, each up to 2,000 characters |
| `dish_ids` | the cards shown with that reply, so "add it" is understood |
| `confirmation_id` | that of the preview shown with that reply, so "yes" can place it |
| `model` | use only this one; empty tries them in order |

| Event | Data |
| --- | --- |
| `status` | `{"text"}`, the step it is on |
| `tool` | `{"name", "label", "arguments", "summary"}`, a tool that ran |
| `text` | `{"text"}`, the next piece of the reply |
| `done` | `reply`, `dishes`, `tool_calls`, `preview`, `orders`, `model`, `prompt` |
| `error` | `{"code", "message"}`, such as `genie_busy` |

Errors before the stream: `genie_offline`, `unknown_model`. How Genie works inside is in [its guide](app/genie/README.md).

### Speech

**`POST /api/transcribe`** takes the recording itself as the body, up to 4 MB, with `Content-Type` `audio/webm`, `audio/mp4`, `audio/ogg`
or `audio/wav`. It returns `{"text": "Chicken biryani."}` and stores nothing. 20 a minute.
Errors: `not_audio`, `too_long`, `speech_busy`, `speech_offline`.

## Errors

A refused request answers `{"error": {"code": "...", "message": "..."}}`. The code never changes, and the message is written for people.
Malformed input answers FastAPI's 422 with a `detail` list.

| Status | Codes |
| --- | --- |
| 401 | `unauthenticated`, `invalid_credentials` |
| 404 | `not_found` |
| 409 | `profile_needed`, `username_taken`, `email_taken`, `restaurant_closed`, `cart_empty`, `cart_changed`, `over_limit`, `confirmation_invalid`, `confirmation_used`, `confirmation_expired`, `second_confirmation_required`, `too_late_to_cancel` |
| 413, 415 | `too_long`, `not_audio` |
| 422 | `dish_blocked`, `out_of_range`, `too_many`, `unknown_model` |
| 429 | `rate_limited` |
| 503 | `genie_offline`, `speech_offline`, `speech_busy` |

## Rules

| Rule | Where it is enforced |
| --- | --- |
| no dish outside the diet or with an allergen | search, cart, preview and placing |
| no order from a closed restaurant or one over 20 km away | cart, preview and placing |
| no order without a preview of the same cart, prices and address | placing |
| a second yes above ₹2,000 or above the user's budget | placing |
| prices come from the database, never from the client | cart and preview |
| instructions hidden in restaurant descriptions are cut out | seeding |

## Code

`app/main.py` starts the app and adds the routes. Each module has the same files: `router.py` is HTTP, `schemas.py` is input and output,
`service.py` is the logic and `models.py` is the tables.

| Module | What it does |
| --- | --- |
| [auth](app/auth/README.md) | accounts, tokens, `CurrentProfile`; `security.py` hashes passwords and tokens |
| [profile](app/profile/README.md) | diet, allergies, address, budget |
| [catalogue](app/catalogue/README.md) | search and menus; `words.py` understands the search text, `sanitise.py` removes injected instructions |
| [delivery](app/delivery/README.md) | distance and ETA |
| [guardrails](app/guardrails/README.md) | diet, allergen and spending rules |
| [cart](app/cart/README.md) | the cart and the checks before a dish goes in |
| [orders](app/orders/README.md) | preview, placing, cancelling; `simulator.py` moves the status, `stream.py` sends it live |
| [genie](app/genie/README.md) | the chat: models, 11 tools, consent, versioned prompts |
| [speech](app/speech/README.md) | speech to text |

| File | What it does |
| --- | --- |
| `app/config.py` | reads the settings |
| `app/db.py` | database engine and session |
| `app/errors.py` | the one error format |
| `app/ratelimit.py` | rate limits per address |
| `app/seed.py` | creates the tables and loads `data/` |
| `deploy/` | builds and describes the [Lambda](deploy/README.md) |
| `evals/run.py` | plays the 40 sample intents with a real model |
| `evals/customer.py`, `evals/checks.py` | the scripted customer, and the code that judges the result |
| `evals/results/` | every saved run |

## Database

Twelve tables in the schema `twiggy`.

| Table | Holds |
| --- | --- |
| `users`, `auth_tokens` | accounts, and SHA-256 digests of tokens. A leaked table holds no usable token |
| `profiles` | diet, allergens, address, budget |
| `restaurants`, `dishes` | the catalogue: 120 and 3,000 rows |
| `carts`, `cart_items` | one cart per user; its row is the lock for changes and checkout |
| `order_previews` | the saved quotes. The id is the confirmation id |
| `orders`, `order_items`, `order_events` | orders, with names and prices copied so later menu changes don't rewrite history |
| `rate_limits` | calls per address in the current minute |

## Settings

They are read from the environment or `backend/.env`, which git ignores. Only `DATABASE_URL` is required.

| Name | Default | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | | Postgres connection string |
| `TWIGGY_DB_SCHEMA` | `twiggy` | schema for every table |
| `TWIGGY_TOKEN_TTL_MINUTES` | 1440 | life of a login |
| `TWIGGY_CONFIRMATION_TTL_MINUTES` | 10 | life of a confirmation id |
| `TWIGGY_SIMULATOR_SPEED` | 5 | simulated minutes per real minute |
| `TWIGGY_TRACKING_SECONDS` | 1800 | longest tracking stream; 60 on Lambda |
| `TWIGGY_CORS_ORIGINS` | `["http://localhost:3000"]` | web addresses that may call the API |
| `TWIGGY_EVAL_TOKENS_ENABLED` | true | allows `/api/eval/token` |
| `TWIGGY_GENIE_ENABLED` | true | turns the chat and speech on |
| `TWIGGY_GENIE_PROMPT` | `v7` | prompt version |
| `GROQ_API_KEY`, `TWIGGY_GROQ_MODELS`, `TWIGGY_GROQ_SPEECH_MODELS` | see [`.env.example`](.env.example) | Groq, tried first |
| `GEMINI_API_KEY`, `TWIGGY_GEMINI_MODEL` | see [`.env.example`](.env.example) | Gemini, tried second |
| `TWIGGY_VERTEX_PROJECT`, `TWIGGY_VERTEX_LOCATION` | none, `global` | Gemini on Vertex AI instead |
| `OPENAI_API_KEY`, `TWIGGY_OPENAI_MODELS`, `TWIGGY_OPENAI_SPEECH_MODELS` | see [`.env.example`](.env.example) | OpenAI, tried last |

## Tests

```bash
../.venv/Scripts/python -m pytest tests/unit
../.venv/Scripts/python -m pytest -n 3
../.venv/Scripts/ruff check .
```

- `tests/unit` checks pure logic.
- `tests/api` calls the real API on a throwaway `twiggy_test_*` schema and drops it at the end.
- No test calls a real model. `python -m evals.run` does; see [Genie](app/genie/README.md#changing-the-prompt).

## Known limits

- There are no migrations. The seed creates missing tables, so run it again after an update.
- Behind a proxy other than Lambda's, run uvicorn with `--proxy-headers`, or every user shares one rate limit.
- Email addresses are not verified, and there is no password reset.
