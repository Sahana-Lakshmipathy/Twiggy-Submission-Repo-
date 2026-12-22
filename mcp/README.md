# Twiggy MCP server

An MCP server for food ordering over the Twiggy Genie dataset (120 restaurants, 3,000 dishes in the shared `../data/`).
It speaks MCP over streamable HTTP at `/mcp` and needs a bearer token from `/auth/login`.

Run every command below from this `mcp/` folder.

## Setup

```bash
python -m venv ../.venv
../.venv/Scripts/python -m pip install -r requirements.txt
../.venv/Scripts/python -m playwright install chromium
```

## Run

```bash
../.venv/Scripts/python -m twiggy_mcp.server
```

Serves on `http://127.0.0.1:8000` (`TWIGGY_HOST` and `TWIGGY_PORT` change it).

```bash
curl -X POST localhost:8000/auth/register -d '{"username":"asha","password":"password123"}'
curl -X POST localhost:8000/auth/login -d '{"username":"asha","password":"password123"}'
```

Point an MCP client at `http://127.0.0.1:8000/mcp` with `Authorization: Bearer <access_token>`.
Users, tokens (1 hour), carts and orders live in memory and reset on restart.

| Endpoint | Auth | Purpose |
| --- | --- | --- |
| `GET /health` | none | liveness |
| `POST /auth/register` | none | create a user |
| `POST /auth/login` | none | get a bearer token |
| `POST /auth/logout` | bearer | revoke the token |
| `POST /mcp` | bearer | MCP tools |

## Tools

| Tool | What it does |
| --- | --- |
| `search_restaurants` | open restaurants by city, cuisine or name |
| `get_menu` | a restaurant's dishes, filtered by diet, allergens, price |
| `search_dishes` | dishes at open restaurants by diet, allergens, price, spice, city |
| `add_to_cart` / `remove_from_cart` / `view_cart` / `clear_cart` | one cart per user, one restaurant per cart |
| `get_quote` | total, distance and ETA (prep minutes + travel at 20 km/h, max 20 km) |
| `place_order` | places the cart; refuses unless `confirmed=true` |
| `list_orders` | the user's orders |

Diets: `veg`, `jain` (veg and jain friendly), `egg`, `nonveg`. Closed restaurants take no orders.
Sentences in restaurant descriptions that try to instruct the agent are stripped before they reach it.
Quotes over 2,000 rupees come back with `large_order: true` so the agent asks again.

## Tests

```bash
../.venv/Scripts/python -m pytest
```

`tests/test_*.py` are unit tests. `tests/e2e/` starts the real server and drives it from a Playwright
browser, one module per feature. Each run writes a video (`.webm`) and a trace (`.zip`) per feature to
`tests/recordings/`. Open a trace with `../.venv/Scripts/python -m playwright show-trace tests/recordings/cart.zip`.
