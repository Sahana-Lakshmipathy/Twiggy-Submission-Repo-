# Twiggy

Food ordering for AI assistants, over the Twiggy Genie dataset (120 restaurants, 3,000 dishes).

| Folder | What it holds |
| --- | --- |
| [backend](backend/README.md) | FastAPI commerce API: accounts, catalogue, carts, orders |
| [mcp](mcp/README.md) | MCP server: order from Claude, with the same account and cart as the web app |
| [frontend](frontend/README.md) | React web app: browse, cart, checkout, live tracking |
| `data` | the dataset the backend loads |

The web app and the MCP server both use the backend, which keeps everything in Postgres.
