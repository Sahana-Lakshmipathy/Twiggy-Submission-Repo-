# Twiggy

Food ordering for AI assistants, over the Twiggy Genie dataset (120 restaurants, 3,000 dishes).

| Folder | What it holds |
| --- | --- |
| [backend](backend/README.md) | FastAPI commerce API: accounts, catalogue, carts, orders |
| [mcp](mcp/README.md) | MCP server with the ordering tools |
| [frontend](frontend/README.md) | React web app: browse, cart, checkout, live tracking |
| `data` | the dataset, shared by the backend and the MCP server |

The MCP server still uses its own in-memory users and carts. Connecting it to the backend is the next step there.
