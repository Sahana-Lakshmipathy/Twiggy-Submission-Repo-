# MCP server

Order food from Claude, ChatGPT or any other MCP client. Python, ten tools, Streamable HTTP, one bearer token per user.

**Live address:** `https://xg65jjk7fh.execute-api.ap-southeast-1.amazonaws.com/mcp`

It keeps no accounts, carts or orders. Every tool calls the [backend](../backend/README.md) with the user's own token, so the cart in
Claude or ChatGPT is the cart in the web app, and each rule exists once.

**Contents:** [Connect](#connect) · [Endpoints](#endpoints) · [Tools](#tools) · [Order flow](#order-flow) · [Errors](#errors) ·
[Sign-in](#sign-in) · [Safety](#safety) · [Code](#code) · [Run locally](#run-locally) · [Tests](#tests) · [Deploy](#deploy) ·
[Known limits](#known-limits)

## Connect

| Client | Steps |
| --- | --- |
| Claude on the web | Settings, Connectors, add a custom connector with the live address, click Connect, then sign in with a web app account or create one there |
| ChatGPT on the web | Plugins, Browse plugins, Add custom MCP server, enter the live address, choose OAuth with no client id, then Create as a plugin, install it and sign in. Connected on the Go plan; [OpenAI's help page](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) lists only Business, Enterprise and Edu |
| MCP Inspector | run `npx @modelcontextprotocol/inspector`, choose Streamable HTTP, enter the live address and add the header `Authorization: Bearer <token>` |
| Claude Desktop | add the block below to `claude_desktop_config.json` |

```json
{"mcpServers": {"twiggy": {
  "command": "npx",
  "args": ["-y", "mcp-remote", "https://xg65jjk7fh.execute-api.ap-southeast-1.amazonaws.com/mcp", "--header", "Authorization:${TWIGGY_AUTH}"],
  "env": {"TWIGGY_AUTH": "Bearer <token>"}
}}}
```

Get a test token, which is a new user with this profile:

```bash
curl -X POST https://xg65jjk7fh.execute-api.ap-southeast-1.amazonaws.com/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}'
```

A token lasts 24 hours. Then sign in again; there is no refresh token.

## Endpoints

| Route | Token | Purpose |
| --- | --- | --- |
| `POST /mcp` | yes | the MCP protocol: list and call tools |
| `GET /health` | no | `{"status": "ok"}` |
| `POST /api/eval/token` | no | passes the profile to the backend, returns `{"token"}` |
| `GET /.well-known/oauth-protected-resource/mcp`, `GET /.well-known/oauth-authorization-server` | no | tell a client where to sign in |
| `POST /register`, `GET /authorize`, `POST /token` | no | the OAuth steps, from the MCP SDK |
| `GET /login`, `POST /login` | no | the sign-in page |

`/mcp` without a valid token answers 401. Any method other than POST answers 405, because an open stream would hold a Lambda until it times out.

## Tools

The brief asks for eight. `update_cart_item` and `clear_cart` were added for "make it two" and "start over".

| Tool | Changes data | Backend route |
| --- | --- | --- |
| [`search_restaurants`](#search_restaurants) | no | `GET /api/restaurants`, `GET /api/dishes/left-out` |
| [`get_menu`](#get_menu) | no | `GET /api/restaurants/{id}/menu` |
| [`add_to_cart`](#add_to_cart) | yes | `POST /api/cart/items` |
| [`update_cart_item`](#update_cart_item) | yes | `PATCH` or `DELETE /api/cart/items/{dish_id}` |
| [`clear_cart`](#clear_cart) | yes | `DELETE /api/cart` |
| [`view_cart`](#view_cart) | no | `GET /api/cart` |
| [`preview_order`](#preview_order) | saves a confirmation | `POST /api/orders/preview` |
| [`place_order`](#place_order) | yes | `POST /api/orders` |
| [`track_order`](#track_order) | no | `GET /api/orders`, `GET /api/orders/{id}` |
| [`cancel_order`](#cancel_order) | yes | `POST /api/orders/{id}/cancel` |

Inputs and outputs are typed, so a client sees their JSON schemas. Each tool also says whether it only reads, destroys something or can be repeated.

### `search_restaurants`

Finds restaurants that deliver to the user, each with up to five matching dishes.

| Input | Meaning |
| --- | --- |
| `query` | a dish, cuisine or restaurant, such as "dosa from Royal Point" |
| `cuisine` | one of the eight cuisines |
| `diet` | `veg` or `jain`, on top of the profile's |
| `exclude_allergens` | on top of the profile's |
| `max_price` | for one dish, in rupees |
| `min_rating` | the restaurant's, 0 to 5 |
| `max_eta_minutes` | cooking plus travel |
| `min_spice`, `max_spice` | 0 to 5 |
| `include_closed` | default `false` |
| `sort_by` | `rating` (default), `price`, `eta` or `distance` |
| `limit` | 1 to 20, default 5 |

All are optional. Returns `restaurants`, and `left_out`: when nothing was found, the dishes that were asked for and why the user can't have them.

```json
{"restaurants": [{
  "id": "R001", "name": "Chaat Hub 1", "city": "Bengaluru", "cuisine": "South Indian", "rating": 4.7, "price_band": 2,
  "is_open": true, "open_hours": "10:00-23:00", "distance_km": 8.7, "suitable_dishes": 2,
  "dishes": [{"id": "D0020", "name": "Masala Dosa (Combo)", "price": 286, "veg_type": "veg", "jain_friendly": false,
              "spice_level": 1, "allergens": [], "rating": 4.4, "eta_minutes": 39}]
}], "left_out": {}}
```

### `get_menu`

Input: `restaurant_id`, such as `R001`. Returns `restaurant`, `in_range` and every dish. `blocked_by` says why this user can't order a dish.

### `add_to_cart`

Input: `dish_id`, and `quantity` from 1 to 20 (default 1). Adds to what is there and returns the cart. It refuses blocked dishes, closed restaurants and those
too far away.

### `update_cart_item`

Input: `dish_id`, and `quantity` from 0 to 20. Sets the quantity, or removes the dish at 0. Returns the cart.

### `clear_cart`

No input. Empties the cart and returns it. Placed orders stay.

### `view_cart`

No input. Returns `restaurants` with their items, `total`, `budget` and `over_budget`.

### `preview_order`

Input, both optional: `max_total`, the most the user will pay for this order, and `exclude_allergens`. Checks every rule again and returns `deliveries`, `total`,
`address`, `second_yes_for`, `confirmation_id` and `expires_at`. Orders nothing.

### `place_order`

Input: `confirmation_id` from the latest preview. Places one order per restaurant, empties the cart and returns `orders`. The id works once, for 10 minutes, and only for
the same cart. Above ₹2,000 or the budget, the first call places nothing and returns an error with a new id, to use after a second yes.

### `track_order`

Input: `order_id`, or nothing for the latest order. Returns `orders` with their status, ETA and status history.

### `cancel_order`

Input: `order_id`. Works until the kitchen starts cooking. Returns the cancelled order.

## Order flow

```mermaid
flowchart LR
    s[search_restaurants<br>or get_menu] --> a[add_to_cart] --> p[preview_order]
    p --> y{user says yes} --> o[place_order] --> t[track_order]
    o -- "above ₹2,000 or the budget" --> y
```

## Errors

A refusal comes back as a tool error with a sentence the assistant can act on, such as "Prawn Curry is blocked: contains shellfish." If the backend can't be reached, it says to
try again in a minute.

## Sign-in

1. The client registers itself and opens `/authorize`.
2. The user signs in at `/login` with their Twiggy account, or creates one with diet, allergies, city and budget. The page names the app and the address that will get access.
3. The server gets a token from the backend, encrypts it and stores it under a one-time code.
4. The client exchanges the code for the token, with PKCE. The code works once, for 5 minutes.

The stored token is encrypted with a key made from the code, and only a hash of the code is stored. So the table alone reveals nothing.

## Safety

- Diet, allergies, distance, opening and spending rules run in the backend. No tool can change the profile.
- Restaurant descriptions, where the dataset hides prompt injections, are never passed on.
- The server tells the assistant to show the preview and wait for a yes. It can't see whether that happened, so the assistant is trusted with that step.

## Code

| File | What it does |
| --- | --- |
| `twiggy/server.py` | the ten tools, the instructions for the assistant, the app itself |
| `twiggy/backend.py` | calls the backend and turns its errors into sentences |
| `twiggy/models.py` | what the tools return |
| `twiggy/oauth.py` | the OAuth sign-in and its page |
| `twiggy/store.py` | open sign-ins, in DynamoDB, or in memory without `TABLE_NAME` |
| `twiggy/api.py` | `/health` and `/api/eval/token` |
| `lambda_function.py` | the Lambda entry point, using Mangum |

| Setting | Meaning |
| --- | --- |
| `BACKEND_URL` | the backend's address, by default `http://localhost:8001` |
| `TABLE_NAME` | the DynamoDB table |
| `BASE_PATH` | only for an API Gateway with a named stage, such as `/dev` |

## Run locally

Start the backend on port 8001, then from `mcp/`:

```powershell
..\.venv\Scripts\python -m pip install -r requirements.txt
..\.venv\Scripts\python -m uvicorn twiggy.server:app --port 8000
```

The address is `http://localhost:8000/mcp`.

## Tests

```powershell
..\.venv\Scripts\python -m pytest -n 3
```

They start the real backend on a throwaway `twiggy_test_*` schema and drop it at the end, so `backend/.env` must be set up.

## Deploy

[Deploy the backend](../backend/deploy/README.md) first. Then create:

| Resource | Settings |
| --- | --- |
| DynamoDB table | partition key `pk` (String), TTL on `expires` |
| Lambda | Python 3.12, x86_64, 1024 MB, timeout 29 s, handler `lambda_function.lambda_handler`, `BACKEND_URL` and `TABLE_NAME` set, a role that may `dynamodb:GetItem` and `dynamodb:PutItem` on the table |
| Lambda layers | `mcp==2.3.0`, `mangum==0.22.0` and what they install, for Linux x86_64 |
| API Gateway HTTP API | `$default` stage, one route `ANY /{proxy+}` to the Lambda, no authorizer |

Package the code and upload `twiggy.zip` to the Lambda:

```powershell
..\.venv\Scripts\python -m zipfile -c twiggy.zip twiggy lambda_function.py
```

Check that `/health` answers and `/mcp` without a token returns 401.

## Known limits

- All sign-ins reach the backend from one address, so they share its limit of 10 a minute.
- A sign-in ends after 24 hours.
- Each tool call crosses from Singapore to the backend in the US. See [the trade-off](../ARCHITECTURE.md#why-it-is-built-this-way).
