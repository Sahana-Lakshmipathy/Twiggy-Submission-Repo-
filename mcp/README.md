# Twiggy MCP server

Order food from any MCP client. Python, Streamable HTTP at `/mcp`, a bearer token per user. Runs locally or on
API Gateway + Lambda + DynamoDB. Restaurants and dishes come from the dataset files in `twiggy/data`.

| File | What it does |
|---|---|
| `twiggy/server.py` | The MCP tools and the token check |
| `twiggy/accounts.py` | Sign-up, login, tokens |
| `twiggy/oauth.py` | OAuth sign-in page, for Claude's website |
| `twiggy/api.py` | The HTTP endpoints under `/api` |
| `twiggy/service.py` | Search, cart, confirmation, orders |
| `twiggy/catalog.py` | Loads the dataset; ETA, the diet and allergen rule |
| `twiggy/store.py` | DynamoDB, or memory when `TABLE_NAME` is not set |
| `lambda_function.py` | Lambda entry point |

## Get a test token

```
POST /api/eval/token
{"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}

-> {"token": "twg_...", "expires_at": "..."}
```

Every call creates a new user with that profile. `diet` is `veg`, `jain`, `eggetarian` or `nonveg`. Send the token to
`/mcp` as `Authorization: Bearer <token>`. It lasts 7 days. Without a valid token, `/mcp` returns 401.

Real users: `POST /api/signup` with `{"email", "password", "profile": {...}}`, then `POST /api/login` with
`{"email", "password"}`. Both return a token. `GET` and `PUT /api/profile` read and change the profile.

## Connect from Claude's website

Add a custom connector with the URL `https://<api-id>.execute-api.<region>.amazonaws.com/mcp` and click Connect. A Twiggy
page opens to sign in or create an account. Leave the OAuth client ID and secret empty; Claude registers itself.
The sign-in lasts 7 days.

## Run locally

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install mcp==2.3.0 mangum==0.22.0 uvicorn
.venv\Scripts\python -m uvicorn twiggy.server:app --port 8000
```

To connect, run `npx @modelcontextprotocol/inspector`, choose Streamable HTTP,
enter `http://localhost:8000/mcp` and add the `Authorization` header.

Claude Desktop (`claude_desktop_config.json`):

```json
{"mcpServers": {"twiggy": {
  "command": "npx",
  "args": ["-y", "mcp-remote", "https://<api-id>.execute-api.<region>.amazonaws.com/mcp", "--header", "Authorization:${TWIGGY_AUTH}"],
  "env": {"TWIGGY_AUTH": "Bearer <token>"}
}}}
```

## Tools

The brief's eight: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`,
`track_order`, `cancel_order`. Two more for edits such as "make it two": `update_cart_item`, `clear_cart`.

## Rules enforced in code

- A dish with the user's allergen or outside their diet cannot be added or ordered. No tool can change the profile.
- `place_order` needs the id from the user's latest `preview_order`. It lasts 10 minutes, works once, and only for that
  cart and address. Using it, creating the order and emptying the cart are one conditional database write.
- Above ₹2,000 the first `place_order` places nothing and returns a new id for a second confirmation.
- `preview_order` refuses a total above `max_total` and warns above the budget.
- Closed restaurants (`is_open: false`) and restaurants in other cities cannot take orders.
- Restaurant descriptions are dropped when the dataset loads, so injected text never reaches a model.

The server cannot see whether a person really said yes; the agent still has to ask.

ETA is the longest prep time plus straight-line travel at 25 km/h. Totals are dish prices only.

## Data model

One DynamoDB table, partition key `pk`. Each item is a JSON document with a version, saved only if the version is unchanged.

| `pk` | Holds |
|---|---|
| `user#<id>` | Profile, cart, pending confirmation, latest 50 orders |
| `email#<email>` | Password hash (scrypt) and user id |
| `token#<sha256 of token>` | User id |
| `client#`, `signin#`, `code#` | OAuth clients, open sign-ins (15 minutes) and one-time codes (5 minutes) |

## Deploy

1. DynamoDB: create table `twiggy`, partition key `pk` (String). Turn on TTL for the attribute `expires`.
2. Package: zip `twiggy` and `lambda_function.py` together. The libraries `mcp==2.3.0` and `mangum==0.22.0` must be on the
   Lambda as well, in their Linux x86_64 versions, for example as a layer.
3. Lambda: Python 3.13, x86_64, handler `lambda_function.lambda_handler`, 1024 MB, timeout 29 s. Upload the zip, set
   `TABLE_NAME=twiggy`, and allow `dynamodb:GetItem` and `dynamodb:PutItem` on the table in the execution role.
4. API Gateway (HTTP API, `$default` stage): one route, `ANY /{proxy+}`, to the Lambda, without an authorizer.

Optional variables: `SIM_SPEED=60` makes a 30-minute delivery take 30 seconds. `EVAL_TOKENS=off` turns off test tokens.
`BASE_PATH=/dev` is needed only for a named stage.
