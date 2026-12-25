# Twiggy

Food ordering for AI assistants, over the Twiggy Genie dataset (120 restaurants, 3,000 dishes).

| Folder | What it holds |
| --- | --- |
| [backend](backend/README.md) | FastAPI commerce API: accounts, catalogue, carts, orders |
| [mcp](mcp/README.md) | MCP server with the ordering tools, deployed on AWS Lambda |
| [frontend](frontend/README.md) | React web app: browse, cart, checkout, live tracking |
| `data` | the dataset the backend loads; the MCP server carries its own copy |

The MCP server keeps its own users, carts and orders in DynamoDB, separate from the backend's Postgres.
