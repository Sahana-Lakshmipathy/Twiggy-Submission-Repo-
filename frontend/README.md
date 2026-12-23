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
| `/signup`, `/login` | username, email and password |
| any, until the profile is saved | Get started: diet, then allergies, then delivery |
| `/` | search dishes or restaurants; filters live in the URL |
| `/restaurants/:id` | menu, with blocked dishes and the reason on request |
| `/checkout` | one preview for every restaurant in the cart, then one yes, or two when the backend asks |
| `/orders`, `/orders/:id` | history and live tracking, with cancel |
| `/profile` | edit the profile |
| `/credits` | who took the food photos, and their licences |

The cart panel sits beside every signed-in screen, and becomes a bottom sheet on a phone. The Genie chat floats over
them. The theme button starts from the system's theme and remembers the choice.

## How it fits together

| File | Input | What it does | Output |
| --- | --- | --- | --- |
| `src/api.ts` | method, path, body | adds the token, turns failures into `ApiError` | typed data |
| `src/auth.tsx` | login or signup details | keeps the token, ends the session on a 401, knows when a profile is needed | `useAuth()` |
| `src/cart.tsx` | dish and quantity | sends one cart change at a time | `useCart()` |
| `src/useLoad.ts` | a key and a loader | loads when the key changes, drops late answers | data, error, loading, reload |
| `src/theme.ts` | a click | sets the page's `color-scheme`, which every colour follows | `useTheme()` |
| `src/food.ts` | dish name, or cuisine | finds the photo in `src/assets/food` | an image address |
| `src/tracking.ts` | order id | reads server-sent events, reconnects when dropped | the latest order |

Diet, allergen, price and confirmation rules are the backend's. The app shows its answers and never works around them.

## Connecting Genie

`src/components/GenieChat.tsx` is finished on this side, but no AI model is behind it yet, and it says so when asked
anything. It becomes live once the backend answers this route:

```
POST /api/chat
{"messages": [{"role": "user", "content": "Paneer biryani under 300"}]}
-> {"reply": "..."}
```

`messages` is the whole conversation. After each reply the cart panel reloads, because Genie may have changed the cart.

## Food photos

`src/assets/food` holds one photo for each dish in the dataset, from Wikimedia Commons. `credits.json` lists the author
and licence of each and feeds `/credits`. A new photo needs a file named after the dish, such as `masala-dosa.webp`
(640 by 480), and an entry in `credits.json`. Restaurants are shown with a dish of their cuisine.

## Tests

```bash
npm run lint
npm test
npm run build
npx playwright install chromium   # once
npm run e2e
```

`tests/unit` runs the whole app against a fake backend. `tests/e2e` starts the real backend (it needs `backend/.env` and
the Python environment) and a production build of the app on its own `twiggy_test_*` database schema, drives it in Chromium and drops the schema.
