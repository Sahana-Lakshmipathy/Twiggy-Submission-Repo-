# Frontend: Twiggy web app

React 19 and TypeScript, built with Vite, styled with Tailwind CSS 4. It shows what the [backend](../backend/README.md) answers and holds no
business rules.

**Live address:** https://twiggy-demo-frontend.amplify.app

**Contents:** [Set up](#set-up) · [Screens](#screens) · [API calls](#api-calls) · [State and data](#state-and-data) ·
[Components](#components) · [Genie](#genie) · [Voice input](#voice-input) · [Location](#location) · [Styling](#styling) ·
[Food photos](#food-photos) · [Tests](#tests) · [Deploy](#deploy) · [Browser support](#browser-support)

## Set up

Start the backend on port 8001, then from `frontend/`:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. To use another backend, copy `.env.example` to `.env.local` and change `VITE_API_URL`, the only setting. The backend
must list the web app's address in `TWIGGY_CORS_ORIGINS`.

| Package | Used for |
| --- | --- |
| `react`, `react-dom`, `react-router` | the interface and its pages |
| `@phosphor-icons/react` | icons |
| `@fontsource-variable/plus-jakarta-sans` | the font, served with the app |
| `leaflet` | the map, loaded only when needed |

## Screens

| Path | Page | What it does |
| --- | --- | --- |
| `/signup`, `/login` | `AuthPage` | create an account or log in |
| any, until the profile is saved | `GetStartedPage` | asks for diet, allergies and delivery address |
| `/` | `BrowsePage` | search dishes or restaurants, with filters |
| `/restaurants/:id` | `MenuPage` | one menu; blocked dishes on request, with the reason |
| `/genie` | `GeniePage` | the chat, with the live cart beside it |
| `/checkout` | `CheckoutPage` | the preview, then one yes, or two when the backend asks |
| `/orders`, `/orders/:id` | `OrdersPage`, `OrderPage` | past orders, live tracking, cancel |
| `/profile` | `ProfilePage` | change the profile |
| `/credits` | `CreditsPage` | who took the food photos, and their licences |

## API calls

`src/api.ts` is the only file that knows the backend's address. It adds the token, turns every failure into an `ApiError` with the backend's `code`, and ends the
session on a 401.

| Function | Route | Used by |
| --- | --- | --- |
| `signup`, `login`, `logout` | `POST /api/auth/...` | `auth.tsx` |
| `profile`, `saveProfile` | `GET`, `PUT /api/profile` | `auth.tsx` |
| `restaurants`, `dishes` | `GET /api/restaurants`, `GET /api/dishes` | Browse, 12 at a time |
| `menu` | `GET /api/restaurants/{id}/menu` | Menu |
| `cart`, `addItem`, `setQuantity`, `removeItem`, `clearCart` | `/api/cart` | `cart.tsx` |
| `preview`, `placeOrder` | `POST /api/orders/preview`, `POST /api/orders` | Checkout |
| `orders`, `cancelOrder` | `GET /api/orders`, `POST /api/orders/{id}/cancel` | Orders |
| `orderUpdates` in `tracking.ts` | `GET /api/orders/{id}/events` | live tracking |
| `chatModels`, `chat` | `GET /api/chat/models`, `POST /api/chat` | Genie |
| `transcribe` | `POST /api/transcribe` | the mic |

## State and data

| File in `src` | What it does |
| --- | --- |
| `main.tsx`, `App.tsx` | start the app; choose the pages for signed out, new and signed-in users |
| `auth.tsx` | `useAuth()`: keeps the token, in the browser or only in the tab without "remember me" |
| `cart.tsx` | `useCart()`: the live cart, one change at a time so a slow answer can't overwrite a newer one |
| `genie.tsx` | `useGenie()`: the conversation, kept while you visit other pages |
| `serverEvents.ts` | reads server-sent events from a `fetch`, because `EventSource` can't send a token |
| `tracking.ts` | follows an order and reconnects when the stream drops |
| `useLoad.ts`, `usePages.ts` | load data and further pages, and drop late answers |
| `search.ts` | keeps the search in the URL, so back, reload and sharing work |
| `usePlaceOrder.ts` | places the previewed order, and handles the second yes |
| `useSpeech.ts`, `recorder.ts` | record until the speaker pauses, then get the text |
| `location.ts` | finds the user and the nearest Twiggy city |
| `validation.ts` | checks the login and signup forms by the backend's rules |
| `format.ts` | prices, times, status and model names |
| `food.ts` | finds the photo for a dish or cuisine |
| `theme.ts` | light and dark, remembered; starts from the system's choice |
| `types.ts` | the shapes the backend returns |

## Components

A page only lays out its screen. Parts of one screen are in their own folder of `src/components`; shared parts are in `src/components` itself.

| Folder | Parts |
| --- | --- |
| shared layout | `Shell` (header, phone tab bar, Ask Genie button), `Brand`, `ProfileMenu`, `ThemeToggle`, `CartPanel` (the cart drawer) |
| shared food | `DishCard`, `FoodPhoto`, `Stepper` (quantity), `OrderLines` |
| shared states | `LoadState`, `Loader`, `MoreOnScroll`, `EmptyState`, `Unavailable` (closed or too far away), `ErrorScreen` |
| shared forms | `TextField`, `PasswordField`, `ProfileFields`, `MicButton` |
| shared looks | `WelcomeLayout`, `WelcomeAside`, `Waves`, `Doodles`, `ui.ts` (class lists for buttons and panels) |
| `browse` | `SearchBox`, `Cuisines`, `Filters`, `Filter`, `ProfileSummary`, `Dishes`, `Restaurants`, `RestaurantCard`, `MatchingRestaurants`, `Results` |
| `cart` | `CartContents`, `FullCart` |
| `checkout` | `Confirm`, `OrderSummary`, `CannotOrder` (what blocks the order, and a way on without it) |
| `genie` | `Conversation`, `Message`, `ToolCalls`, `PreviewCard`, `OrderCard`, `MessageBox`, `ModelPicker`, `Suggestions` |
| `order` | `Timeline`, `CancelOrder` |
| `profile` | `ProfileForm`, `Username`, `DeliverySpot`, `PinMap` |

## Genie

- The reply arrives as server-sent events: each step and tool first, then the text as it is written, then dish cards.
- Names and prices on a card come from the database, never from the model.
- A preview is a card with Yes and Not yet buttons. They send a message like any other, and the app sends the preview's confirmation id along with it.
- A placed order is a card that follows its status live and can cancel it.
- Only the latest nine messages are sent.
- The model picker makes one model answer alone. On Auto, a busy model hands over to the next. It is hidden when there are fewer than two.

## Voice input

The mic is in the Browse search and in Genie. It records until the speaker pauses for 1.5 seconds, and the backend writes it down. Then the search runs or the message is sent, without
another tap. A recording without a voice is never sent, because Whisper makes up words for silence. Browsers allow the mic only on `https` and `localhost`.

## Location

"Use my current location" asks the browser, sets the city and drops a pin on an OpenStreetMap map. A computer has no GPS and can be kilometres off, so the pin can be dragged. The map is
loaded only when it is shown.

## Styling

- Colours are Tailwind tokens in `src/styles.css`. Each holds a light and a dark value, so no component needs `dark:`.
- Animations are `--animate-*` tokens in the same file. They stop for people who ask their system for less motion.
- The font is served with the app, so no request goes to Google.

## Food photos

`src/assets/food` has a photo of each dish from Wikimedia Commons, and `credits.json` with the author and licence of each. To add one, save it under the dish's name, such as
`masala-dosa.webp` (1200 by 900, quality 86), and add its credit. `src/assets/welcome` has the two bowls beside the login form.

## Tests

```bash
npm run lint
npm test
npm run build
npx playwright install chromium   # once
npm run e2e
```

- `tests/unit` runs the whole app against a fake backend.
- `tests/e2e` drives a production build in Chromium against the real backend, on a throwaway `twiggy_test_*` schema. It needs `backend/.env` and the Python environment.

## Deploy

`amplify.jsonc` holds the settings for AWS Amplify. In the Amplify console, set `VITE_API_URL` to the backend's address without the slash at the end. Then, from `frontend/`:

```powershell
aws amplifygen3 deploy --env production --region us-east-1 --cli-connect-timeout 300
```

- Amplify builds the source itself. Don't upload a local `dist`, because it holds the address of your local backend.
- `VITE_API_URL` is read during the build, so deploy again after changing it. It ends up in the browser and is not a secret.
- The backend must [allow the web app's address](../backend/deploy/README.md#link-the-web-app).

## Browser support

Chrome and Edge 123, Firefox 120, Safari 17.5 or newer, because the colours use `light-dark()`.
