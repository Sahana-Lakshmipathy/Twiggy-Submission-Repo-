# Twiggy MCP server

Order food from any MCP client, such as Claude. Python, Streamable HTTP at `/mcp`, a bearer token per user. It keeps no
accounts, carts or orders of its own: every tool calls the [backend](../backend/README.md) with the user's token. So what
you add in Claude is in the web app's cart, and the diet, allergy and confirmation rules exist once.

| Input | Logic | Output |
| --- | --- | --- |
| a tool call with a bearer token | the matching backend route, as that user | the backend's answer, without the fields an assistant should not see |

| File | What it does |
| --- | --- |
| `twiggy/server.py` | the ten MCP tools |
| `twiggy/backend.py` | calls the backend and turns its errors into sentences |
| `twiggy/models.py` | what the tools return |
| `twiggy/oauth.py` | the sign-in page for Claude's website |
| `twiggy/store.py` | open sign-ins, in DynamoDB, or in memory when `TABLE_NAME` is not set |
| `twiggy/api.py` | `GET /health`, and `POST /api/eval/token`, which it passes on to the backend |
| `lambda_function.py` | Lambda entry point |

## Run locally

Start the backend on port 8001 first, then from this `mcp/` folder:

```powershell
..\.venv\Scripts\python -m pip install -r requirements.txt
..\.venv\Scripts\python -m uvicorn twiggy.server:app --port 8000
```

`BACKEND_URL` is the backend's address, `http://localhost:8001` unless you set it.

To connect, run `npx @modelcontextprotocol/inspector`, choose Streamable HTTP, enter `http://localhost:8000/mcp` and add an
`Authorization: Bearer <token>` header.

## Get a token

| For | How |
| --- | --- |
| Claude's website | add a custom connector with the `/mcp` address and click Connect. Sign in with your Twiggy username, or create an account there |
| tests | `POST /api/eval/token` with `{"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}` gives `{"token"}` |
| anything else | `POST /api/auth/login` on the backend |

A token lasts as long as the backend says, 24 hours by default (`TWIGGY_TOKEN_TTL_MINUTES` there). Without a valid one,
`/mcp` returns 401. An account made in the web app needs its diet and allergies filled in before it can sign in here.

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

## Safety

- The backend applies every rule: diet, allergies, closed or distant restaurants, one use per confirmation id, and a
  second yes above ₹2,000 or the user's budget. No tool can change the profile.
- A cart may hold several restaurants. `place_order` then makes one order for each.
- `preview_order` also refuses a total above `max_total`, and allergens to avoid for this order only.
- Restaurant descriptions, where the prompt injections are, are never passed on.
- During a sign-in the user's token is stored encrypted for up to 5 minutes. Only the app that receives the one-time code
  can read it.

The server cannot see whether a person really said yes; the assistant still has to ask.

## Tests

```powershell
..\.venv\Scripts\python -m pytest -n 3
```

They start the real backend on a throwaway `twiggy_test_*` schema and drop it at the end, so `backend/.env` must be set up.

## Deploy

The backend has to be on AWS first, because this server is useless without it.

1. **Backend.** Follow [its guide](../backend/deploy/README.md). Answer `true` to `EvalTokensEnabled` if testers need
   `/api/eval/token`. Note the `ApiUrl` it prints, and check that `<ApiUrl>health` answers `{"status":"ok"}`.
2. **Package**, from this folder:
   ```powershell
   ..\.venv\Scripts\python -m zipfile -c twiggy.zip twiggy lambda_function.py
   ```
3. **Lambda settings.** Set `BACKEND_URL` to the `ApiUrl`. Keep `TABLE_NAME`. `SIM_SPEED` and `EVAL_TOKENS` do nothing any
   more and can go.
4. **Lambda code.** Upload `twiggy.zip`. The libraries stay as they are: `mcp==2.3.0`, `mangum==0.22.0` and what they
   install, in their Linux x86_64 versions, for example as a layer. If they were in the old zip itself, add them to this one.
5. **Check.** `/health` answers, `/mcp` without a token returns 401, and in Claude disconnect and connect the connector
   again. Tokens and accounts from before the change no longer work.

To go back, upload the previous zip. Its accounts and carts are still in the DynamoDB table.

For a first deployment also create:

- a DynamoDB table with partition key `pk` (String) and TTL on the attribute `expires`
- a Lambda on Python 3.13, x86_64, handler `lambda_function.lambda_handler`, 1024 MB, timeout 29 s, whose role may
  `dynamodb:GetItem` and `dynamodb:PutItem` on that table
- an API Gateway HTTP API, `$default` stage, with one route `ANY /{proxy+}` to the Lambda and no authorizer

`BASE_PATH=/dev` is needed only for a named stage. Use the backend's region, because every tool call goes there.

## Known limits

- The backend counts sign-ins per address, and all sign-ins through this server come from one: 10 a minute together.
- There is no refresh token, so Claude's website asks to connect again when the token runs out.
