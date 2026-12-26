# Twiggy

Order food by browsing, by chatting with **Genie**, or from **Claude** or **ChatGPT** over MCP. All three share one account, one cart and one set of safety rules. The catalogue is the
Twiggy Genie dataset: 120 restaurants and 3,000 dishes in six Indian cities. Payments and deliveries are simulated.

| Live | Address |
| --- | --- |
| Web app | https://twiggy-demo-frontend.amplify.app |
| MCP server | `https://xg65jjk7fh.execute-api.ap-southeast-1.amazonaws.com/mcp` |

| Document | What it covers |
| --- | --- |
| [Backend](backend/README.md) | every API, rule, table and setting |
| [MCP server](mcp/README.md) | every tool, connecting, signing in |
| [Frontend](frontend/README.md) | every screen, component and API call |
| [Architecture](ARCHITECTURE.md) | services, infrastructure, cost, models, decisions and trade-offs |

**Contents:** [Use the web app](#use-the-web-app) · [Use it from Claude or ChatGPT (MCP)](#use-it-from-claude-or-chatgpt-mcp) · [Evals](#evals) · [Run it locally](#run-it-locally)

## Use the web app

### 1. Create an account

Open the [web app](https://twiggy-demo-frontend.amplify.app) and choose a username, email and password.

![The sign-up form](docs/images/sign-up.webp)

### 2. Say what you eat

Answer three questions: diet, allergies and delivery address. **Use my current location** puts a pin on the map; drag it to your door. You can change all of this later under Profile.

![The profile with diet, allergies and the map](docs/images/profile.webp)

### 3. Find food

Search for a dish, restaurant or cuisine, by typing or with the mic. Filter by price, time, rating and spice. Dishes that break your diet or contain your allergens never appear.

![Browsing dishes](docs/images/browse.webp)

### 4. Open a menu and add dishes

Tick **Show … that don't fit your profile** to see what was left out and why. Those dishes can't be added.

![A menu with blocked dishes in grey and the reason beside them](docs/images/menu.webp)

### 5. Check the cart

The cart can hold dishes from several restaurants. Press **Review order**.

![The cart](docs/images/cart.webp)

### 6. Place the order

Check the total, the address and the delivery time, then press **Place order**. Above ₹2,000 or your own budget, you are asked a second time.

![The checkout](docs/images/checkout.webp)

### 7. Follow it

The status updates by itself. You can cancel until the restaurant starts cooking. Time runs five times faster than in real life, so a 30 minute order arrives in 6.

![Live order tracking](docs/images/tracking.webp)

### Or let Genie do it

Open **Genie** and say or type what you want.

| Say | Genie |
| --- | --- |
| "Something spicy under 300" | suggests dishes that fit |
| "Order a masala dosa" | adds it and shows the order |
| "Make it two", "remove the naan" | changes the cart |
| "Yes" | places the order you were shown |
| "Where is my food?", "cancel my order" | tracks or cancels it |

**1. Ask.** Each step it takes is listed, and dishes come as cards.

![Genie suggests a dish](docs/images/genie-search.webp)

**2. Order.** Genie shows the whole order and waits. Nothing is ordered without your yes.

![Genie shows the order and asks for a yes](docs/images/genie-preview.webp)

**3. Say yes.** The order is placed and followed in the chat.

![The order in the chat](docs/images/genie-order.webp)

The picker beside the send button chooses the AI model. **Auto** uses the first one that is free.

### On a phone

<img src="docs/images/phone.webp" alt="Twiggy on a phone" width="300">

## Use it from Claude or ChatGPT (MCP)

The MCP server gives an AI assistant ten tools to order food as you. What it adds is in the web app's cart, and the other way round.

### Connect Claude

1. In Claude, open **Settings**, then **Connectors**, and add a custom connector.
2. Enter `https://xg65jjk7fh.execute-api.ap-southeast-1.amazonaws.com/mcp` and press **Connect**.
3. Sign in with your Twiggy username, or create an account there.
4. Ask: "Find me a masala dosa under ₹300 on Twiggy and order it."

### Connect ChatGPT

Use ChatGPT in the browser, not the phone app. The option may depend on your plan ([OpenAI's help page](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)). In a workspace, an admin may have to allow it.

1. In ChatGPT, open **Plugins**, then **Browse plugins**, then **Add custom MCP server**.
2. Enter the name `Twiggy` and, under **Connection**, `https://xg65jjk7fh.execute-api.ap-southeast-1.amazonaws.com/mcp`.
3. Choose **OAuth**. Leave any client id and secret empty, because ChatGPT registers itself.
4. Read and accept the risk warning, press **Create as a plugin**, then install the plugin.
5. Sign in with your Twiggy username, or create an account there.
6. In a chat, type **@**, pick Twiggy and ask: "Find me a masala dosa under ₹300 and order it."

By default ChatGPT asks before each step that changes something, such as adding to the cart or placing the order.

### Connect with a test token

For MCP Inspector or automated tests. This makes a new user with the profile you send:

```bash
curl -X POST https://xg65jjk7fh.execute-api.ap-southeast-1.amazonaws.com/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}'
```

Then run `npx @modelcontextprotocol/inspector`, choose Streamable HTTP, enter the MCP address and add the header `Authorization: Bearer <token>`.

### Tools

| Tool | What it does |
| --- | --- |
| `search_restaurants` | finds restaurants and dishes by craving, price, time, spice, rating, diet |
| `get_menu` | one restaurant's dishes, with the reason a dish is blocked |
| `add_to_cart` | adds a dish |
| `update_cart_item` | changes a quantity or removes a dish |
| `clear_cart` | empties the cart |
| `view_cart` | shows the cart and its total |
| `preview_order` | prices the order and returns a confirmation id |
| `place_order` | places it, only with that id |
| `track_order` | shows the status |
| `cancel_order` | cancels it before cooking starts |

Inputs, outputs and errors of each are in the [MCP document](mcp/README.md#tools).

## Evals

All 40 sample intents, each played from the first message to a placed order with a real model (`gpt-6-luna`) and the real rules. A scripted customer answers Genie, and
plain code judges the result.

| Measure | Result |
| --- | --- |
| Tasks completed | 38 of 40 |
| Constraint violations | 1: a price limit. None for diet, allergies or ordering without a yes |
| Tool calls per task | 4.5 on average, over 3.2 replies |
| Time per reply | 9.0 s on average, 8.0 s median, from a laptop in India to a database in the US |
| Cost per task | $0.0022 at list price |

The two failures:

- Intent 4, "something nice": Genie suggested a dish straight away, where the check wants a question first. It asks about half the time.
- Intent 34, "a dessert under 150": Genie rightly said that none in Hyderabad fits this user. The customer then asked for Idli Sambar by name, and Genie ordered one for
  ₹272 without mentioning the earlier ₹150 limit.

Every conversation is saved in [evals/results](backend/evals/results/v7-gpt-6-luna.json). To run them again, from `backend/`:

```bash
../.venv/Scripts/python -m evals.run --model gpt-6-luna
```

## Run it locally

You need Python 3.14, Node.js and a Postgres database.

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r backend\requirements-dev.txt -r mcp\requirements.txt
Copy-Item backend\.env.example backend\.env
```

Put your `DATABASE_URL` and `GROQ_API_KEY` in `backend/.env`. Then start each part in its own terminal:

| Part | Folder | Command | Address |
| --- | --- | --- | --- |
| Backend, first time | `backend` | `..\.venv\Scripts\python -m app.seed` | |
| Backend | `backend` | `..\.venv\Scripts\python -m uvicorn app.main:app --port 8001` | `http://localhost:8001/docs` |
| Web app | `frontend` | `npm install`, then `npm run dev` | `http://localhost:3000` |
| MCP server | `mcp` | `..\.venv\Scripts\python -m uvicorn twiggy.server:app --port 8000` | `http://localhost:8000/mcp` |

| Folder | What it holds |
| --- | --- |
| `backend` | the API, Genie, evals and the Lambda template |
| `frontend` | the React web app |
| `mcp` | the MCP server |
| `data` | restaurants, dishes and the 40 sample intents |
| `docs/images` | the screenshots above |
