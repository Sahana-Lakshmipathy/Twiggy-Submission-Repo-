# Twiggy Commerce API

FastAPI backend for Twiggy: accounts, restaurants, carts, orders, a delivery simulator and the Genie chat, on Postgres
(Neon).

## Setup

Needs Python 3.14 and a Postgres database. Run every command from this `backend/` folder.

```bash
python -m venv ../.venv
../.venv/Scripts/python -m pip install -r requirements-dev.txt
cp .env.example .env    # then set DATABASE_URL, and GROQ_API_KEY for the chat
../.venv/Scripts/python -m app.seed
../.venv/Scripts/python -m uvicorn app.main:app --reload --port 8001
```

The seed creates a schema called `twiggy` and touches nothing outside it. API docs are at `http://localhost:8001/docs`.

`requirements.txt` is what the app needs to run, and `requirements-dev.txt` adds the tests. To put it on AWS Lambda, see
[deploy](deploy/README.md).

## Get a test token

```bash
curl -X POST localhost:8001/api/eval/token -H "Content-Type: application/json" \
  -d '{"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}'
```

Send it as `Authorization: Bearer <token>`.

## Modules

Each module documents its inputs, business logic and outputs.

| Module | What it does |
| --- | --- |
| [auth](app/auth/README.md) | sign up, log in, tokens, evaluation token |
| [profile](app/profile/README.md) | diet, allergens, address, budget |
| [catalogue](app/catalogue/README.md) | restaurant search, menus, dish search, injection filter |
| [delivery](app/delivery/README.md) | distance and ETA |
| [guardrails](app/guardrails/README.md) | allergen, diet and spending rules |
| [cart](app/cart/README.md) | one cart per user |
| [orders](app/orders/README.md) | preview, confirmation id, lifecycle, live tracking |
| [genie](app/genie/README.md) | the chat: models, search and ordering tools, versioned prompt, streaming |

In a module, `router.py` is HTTP, `schemas.py` is input and output, `service.py` is the logic and `models.py` is the
tables. Business errors are always `{"error": {"code": "...", "message": "..."}}`; malformed input is FastAPI's 422.

## Tests

```bash
../.venv/Scripts/python -m pytest tests/unit
../.venv/Scripts/python -m pytest -n 10
../.venv/Scripts/ruff check .
```

`tests/unit` checks pure logic. `tests/api` calls the real API against a throwaway `twiggy_test_*` schema in the same
database and drops it at the end. No test calls a real model; `python -m evals.run` does, see
[genie](app/genie/README.md).

## Known limits

- Rate limits are per client address, counted in the `rate_limits` table. Behind a proxy other than Lambda's, run uvicorn
  with `--proxy-headers`.
- Tables are created by the seed script, so run it again after an update. There are no migrations yet.
