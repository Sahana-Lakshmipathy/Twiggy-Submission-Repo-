# Twiggy web app

React and TypeScript, built with Vite. It uses the API in [backend](../backend/README.md).

## Run

Start the backend on port 8001 first. Then, from this `frontend/` folder:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. To use another backend, copy `.env.example` to `.env.local` and set `VITE_API_URL`.
The backend must list the web app's address in `TWIGGY_CORS_ORIGINS`.

## Screens

| Path | What it does |
| --- | --- |
| `/signup`, `/login` | account, diet, allergies, address and budget |
| `/` | search dishes or restaurants; filters live in the URL |
| `/restaurants/:id` | menu, with blocked dishes and the reason on request |
| `/checkout` | order preview, then one yes, or two when the backend asks |
| `/orders`, `/orders/:id` | history and live tracking, with cancel |
| `/profile` | edit the profile |

The cart panel sits beside every signed-in screen, and becomes a bottom sheet on a phone.

## How it fits together

| File | Input | What it does | Output |
| --- | --- | --- | --- |
| `src/api.ts` | method, path, body | adds the token, turns failures into `ApiError` | typed data |
| `src/auth.tsx` | login or signup details | keeps the token, ends the session on a 401 | `useAuth()` |
| `src/cart.tsx` | dish and quantity | sends one cart change at a time | `useCart()` |
| `src/useLoad.ts` | a key and a loader | loads when the key changes, drops late answers | data, error, loading, reload |
| `src/tracking.ts` | order id | reads server-sent events, reconnects when dropped | the latest order |

Diet, allergen, price and confirmation rules are the backend's. The app shows its answers and never works around them.

## Adding the Genie chat

Add a page and a route inside `Shell` in `src/App.tsx`. The cart panel is already beside it. After the agent changes the
cart, call `refresh()` from `useCart()` and the panel follows.

## Tests

```bash
npm run lint
npm test
npm run build
npx playwright install chromium   # once
npm run e2e
```

`tests/unit` runs the whole app against a fake backend. `tests/e2e` starts the real backend (it needs `backend/.env` and
the Python environment) on its own `twiggy_test_*` database schema, drives it in Chromium and drops the schema.
