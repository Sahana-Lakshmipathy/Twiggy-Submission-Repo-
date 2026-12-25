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

## What is where

| Folder | What it holds |
| --- | --- |
| [backend](backend/README.md) | FastAPI commerce API: accounts, catalogue, carts, orders |
| [mcp](mcp/README.md) | MCP server: order from Claude, with the same account and cart as the web app |
| [frontend](frontend/README.md) | React web app: browse, cart, checkout, live tracking |
| `data` | the dataset the backend loads |

The web app and the MCP server both use the backend, which keeps everything in Postgres.
