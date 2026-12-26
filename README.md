# Twiggy

Food ordering for AI assistants, over the Twiggy Genie dataset (120 restaurants, 3,000 dishes).

## Try it live

| What | Address |
| --- | --- |
| Web app | https://twiggy-demo-frontend.amplify.app |
| MCP server | https://xg65jjk7fh.execute-api.ap-southeast-1.amazonaws.com/mcp |
| Commerce API | https://vdjhwroxd5loh57bjftl4qsb3u0hhykj.lambda-url.us-east-1.on.aws |

Get a test token, which is a new user with that profile:

```bash
curl -X POST https://xg65jjk7fh.execute-api.ap-southeast-1.amazonaws.com/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}'
```

Send it to the MCP server or the API as `Authorization: Bearer <token>`. In MCP Inspector choose Streamable HTTP. In Claude
add the MCP address as a custom connector and sign in with a web app account.

## Evals

All 40 sample intents, each played out from the first message to a placed order with a real model (`gpt-6-luna`) and the
real rules. A scripted customer answers Genie, and plain code judges the result.

| Measure | Result |
| --- | --- |
| Tasks completed | 39 of 40 |
| Constraint violations | 1: a price limit. None for diet, allergies or ordering without a yes |
| Tool calls per task | 4.5 on average, over 3.2 replies |
| Time per reply | 9.8 s on average, 8.8 s median, from a laptop in India to a database in the US |
| Cost per task | $0.0022 at list price |

The one failure is intent 34, "a dessert under 150". Genie rightly said that none in Hyderabad fits this user. The customer
then asked for Idli Sambar by name, and Genie ordered one for ₹184 without mentioning the earlier ₹150 limit.

Run it yourself from `backend/`; every conversation is saved in
[evals/results](backend/evals/results/v6-gpt-6-luna.json). [More about the evals](backend/app/genie/README.md#changing-the-prompt).

```bash
../.venv/Scripts/python -m evals.run --model gpt-6-luna
```

## What is where

| Folder | What it holds |
| --- | --- |
| [backend](backend/README.md) | FastAPI commerce API: accounts, catalogue, carts, orders |
| [mcp](mcp/README.md) | MCP server: order from Claude, with the same account and cart as the web app |
| [frontend](frontend/README.md) | React web app: browse, cart, checkout, live tracking |
| `data` | the dataset the backend loads |

[ARCHITECTURE.md](ARCHITECTURE.md) explains how the parts fit together, and why the confirmation id lives in code.

The web app and the MCP server both use the backend, which keeps everything in Postgres.
