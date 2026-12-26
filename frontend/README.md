# Twiggy web app

React and TypeScript, built with Vite, styled with Tailwind CSS, with Phosphor icons. It uses the API in [backend](../backend/README.md).

## Run

Start the backend on port 8001 first. Then, from this `frontend/` folder:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. To use another backend, copy `.env.example` to `.env.local` and set `VITE_API_URL`.
The backend must list the web app's address in `TWIGGY_CORS_ORIGINS`.

## Deploy

`amplify.jsonc` holds the settings for [AWS Amplify](https://docs.aws.amazon.com/amplify/latest/userguide/getting-started.html).
In the Amplify console, `VITE_API_URL` must be the backend's `ApiUrl`, without the slash at the end. Then, from this folder:

```powershell
aws amplifygen3 deploy --env production --region us-east-1 --cli-connect-timeout 300
```

The timeout gives a slow connection time to upload the photos. Amplify builds the source itself. Don't upload a local `dist`: it holds the address of your local backend. The backend must
[allow the web app's address](../backend/deploy/README.md#link-the-web-app).

`VITE_API_URL` is read during the build, so deploy again after changing it.

## Screens

| Path | What it does |
| --- | --- |
| `/signup`, `/login` | username, email and password |
| any, until the profile is saved | Get started: diet, then allergies, then delivery |
| `/` | search dishes or restaurants; filters live in the URL |
| `/genie` | the chat with Genie, full screen, with the live cart beside it |
| `/restaurants/:id` | menu, with blocked dishes and the reason on request |
| `/checkout` | one preview for every restaurant in the cart, then one yes, or two when the backend asks |
| `/orders`, `/orders/:id` | history and live tracking, with cancel |
| `/profile` | edit the profile |
| `/credits` | who took the food photos, and their licences |

The header's cart button opens the cart in a drawer on every signed-in screen. The profile icon beside it opens a menu
with the profile, orders, theme and log out. Phones also have a tab bar at the bottom. The Ask Genie
button on wide screens opens the chat. The theme button starts from the system's theme and remembers the choice. Dishes and restaurants load 12
at a time as you scroll.

## How it fits together

| File | Input | What it does | Output |
| --- | --- | --- | --- |
| `src/api.ts` | method, path, body | adds the token, turns failures into `ApiError` | typed data |
| `src/auth.tsx` | login or signup details | keeps the token, ends the session on a 401, knows when a profile is needed | `useAuth()` |
| `src/cart.tsx` | dish and quantity | sends one cart change at a time | `useCart()` |
| `src/genie.tsx` | what the user says | keeps the conversation, shows the reply as it streams in | `useGenie()` |
| `src/serverEvents.ts` | a response | reads server-sent events | one event at a time |
| `src/useSpeech.ts` | the microphone | records with `src/recorder.ts` and has the backend write it down | `useSpeech()` |
| `src/useLoad.ts` | a key and a loader | loads when the key changes, drops late answers | data, error, loading, reload |
| `src/usePages.ts` | a key and a page loader | adds the next page to the list, drops pages of an old search | data, hasMore, loadMore |
| `src/search.ts` | the page's URL | reads and changes the search, and turns it into the backend's filters | `useSearch()` |
| `src/usePlaceOrder.ts` | a previewed order | places it, or asks for a second yes | place, busy, error |
| `src/theme.ts` | a click | sets the page's `color-scheme`, which every colour follows | `useTheme()` |
| `src/food.ts` | dish name, or cuisine | finds the photo in `src/assets/food` | an image address |
| `src/tracking.ts` | order id | reads server-sent events, reconnects when dropped | the latest order |

A file in `src/pages` only lays out its screen. Parts used by one screen are in a folder of `src/components` named after
it (`browse`, `checkout`, `genie`, `order`, `profile`), and shared parts are in `src/components` itself.

Diet, allergen, price and confirmation rules are the backend's. The app shows its answers and never works around them.

## Styling

Colours are Tailwind theme tokens in `src/styles.css`, such as `bg-surface` and `text-muted`. Each holds a light and a
dark value, so components never need `dark:`. Class lists used by more than one screen, such as buttons and panels, are
in `src/components/ui.ts`.

The font is Plus Jakarta Sans from Google Fonts, served with the app rather than from Google. Animations are
`--animate-*` tokens in the same file, and all of them stop for people who ask their system for less motion.
`Loader.tsx` is the steaming bowl shown while waiting, and `Doodles.tsx` draws the faint food icons behind pages.

## Genie

The page is `src/pages/GeniePage.tsx`, with its parts in `src/components/genie`. Replies come from `POST /api/chat` as
server-sent events, described in the backend's `app/genie/README.md`. The chat shows each step and tool call (click one to see
its filters and outcome), then the text as it is written, then the dishes as cards with an Add button. Names and prices on a card come from the database, never from the
model. An order preview is a card with Yes and Not yet buttons, which only send a message like any other. A placed
order is a card that follows its status live. Only the latest nine messages are sent. The model picker beside the send button makes one model answer alone; on Auto a
busy one hands over to the next. It is hidden when the backend has fewer than two models.

## Voice input

`MicButton.tsx` with `src/useSpeech.ts` adds a mic to the Browse search and to Genie. `src/recorder.ts` records until the
speaker pauses, and `POST /api/transcribe` turns the recording into text with Whisper. The search then
runs, or the message goes to Genie. While Genie is still answering, it waits in the message box instead. A recording
without a voice in it is never sent. Browsers only allow the microphone on `https` pages and on `localhost`; elsewhere the
mic is hidden.

## Food photos

`src/assets/food` holds one photo for each dish in the dataset, from Wikimedia Commons. `credits.json` lists the author
and licence of each and feeds `/credits`. A new photo needs a file named after the dish, such as `masala-dosa.webp`
(1200 by 900, WebP quality 86), and an entry in `credits.json`. For one consistent look, dishes are cut out and set on a
dark green backdrop, or kept as a close-up with darkened edges. Restaurants are shown with a dish of their cuisine.
`src/assets/welcome` holds the two bowls beside the login form, credited the same way.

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
