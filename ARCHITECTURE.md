# Architecture

One backend holds the data and every rule. The web app, the MCP server and Genie are three ways into it, and none of them can skip a rule or see another user's data. A person has one cart and
one list of orders across all three.

**Contents:** [Overview](#overview) · [Database](#database) · [Services and infrastructure](#services-and-infrastructure) · [Cost](#cost) · [AI models](#ai-models) ·
[Set-up](#set-up) · [Why it is built this way](#why-it-is-built-this-way) · [Ordering in the chat](#how-an-order-is-placed-in-the-chat) ·
[Confirmation id](#why-the-confirmation-id-lives-in-code) · [Asking and acting](#when-genie-asks-and-when-it-acts) · [Guardrails](#guardrails) ·
[An eval failure](#one-eval-failure-and-what-changed) · [Limits](#limits)

## Overview

```mermaid
flowchart LR
    person([Person]) --> web[Web app<br>React on Amplify]
    assistant([Claude or another<br>MCP client]) --> mcp[MCP server<br>Lambda, Singapore]
    web -- "REST and SSE" --> api
    mcp -- "REST, with the user's token" --> api
    mcp --> dynamo[(DynamoDB<br>open sign-ins)]
    subgraph backend [Backend, one Lambda in N. Virginia]
        api[Commerce API] --> rules[Guardrails and orders]
        genie[Genie] --> rules
        api --> genie
    end
    rules --> db[(Neon Postgres)]
    genie --> models[Groq, then OpenAI]
```

| Part | Does | Keeps |
| --- | --- | --- |
| [backend](backend/README.md) | accounts, catalogue, cart, orders, delivery simulator, Genie, speech | everything, in Postgres |
| [mcp](mcp/README.md) | ten typed tools, and the OAuth sign-in for Claude | open sign-ins and registered clients, in DynamoDB |
| [frontend](frontend/README.md) | browse, cart, checkout, live tracking, the chat | the login token and the open chat, in the browser |

## Database

The entity relationship (ER) diagram of the Postgres schema `twiggy`. **PK** is a primary key, **FK** a foreign key, **U** a unique column, **I** an index, and `?` a column that may be empty. The
forked end of a line is the "many" side.

![ER diagram of all linked tables](docs/images/er-diagram.webp)

| Link | Meaning |
| --- | --- |
| `users` to `profiles`, `carts` | one each. A new user has a cart at once and a profile after the first save |
| `users` to `auth_tokens`, `order_previews`, `orders` | many each |
| `restaurants` to `dishes`, `orders` | a dish belongs to one restaurant, and so does an order |
| `carts` to `cart_items` to `dishes` | a dish is in a cart once, with a quantity |
| `orders` to `order_items`, `order_events` | what was ordered, and when each status was reached |

- Deleting a user deletes everything that is theirs. Restaurants and dishes stay.
- `order_items` copies the name and price, so an old order stays right when the menu changes.
- `rate_limits` is not drawn, because it links to nothing. It counts calls per address.

What each table holds is in the [backend document](backend/README.md#database).

<details>
<summary>Close-ups: users, orders, dishes, carts</summary>

**Users**

![Tables linked to users](docs/images/er-users.webp)

**Orders**

![Tables linked to orders](docs/images/er-orders.webp)

**Dishes**

![Tables linked to dishes](docs/images/er-dishes.webp)

**Carts**

![Tables linked to carts](docs/images/er-carts.webp)

</details>

## Services and infrastructure

| Service | Used for | Set up as |
| --- | --- | --- |
| AWS Amplify Hosting | builds and serves the web app | us-east-1, from `frontend/amplify.jsonc` |
| AWS Lambda | runs the backend | us-east-1, Python 3.14, 1 GB, 120 s, function URL with streaming |
| AWS Lambda Web Adapter | lets that Lambda stream from Python | a layer AWS publishes |
| AWS SAM and CloudFormation | create and update the backend | `backend/deploy/template.yaml` |
| AWS Lambda | runs the MCP server | ap-southeast-1, Python 3.12, 1 GB, 29 s |
| Amazon API Gateway | the MCP server's public address | HTTP API, one route |
| Amazon DynamoDB | the MCP server's OAuth sign-ins | one table, expired rows remove themselves |
| Neon | Postgres for everything else | US East, pooled connection |
| Groq | chat and speech models, tried first | API key |
| OpenAI | chat and speech models, tried last | API key and credits |
| Google Gemini | optional chat model between the two | not set up in the live demo |
| OpenStreetMap | map pictures for the delivery pin | no key |

## Cost

List prices on 26 December 2026. At demo traffic everything fits the free allowances, except OpenAI.

| Service | Free | After that |
| --- | --- | --- |
| [Lambda](https://aws.amazon.com/lambda/pricing/) | 1 million requests and 400,000 GB-seconds a month | $0.20 per million requests, $0.0000166667 per GB-second |
| [Amplify](https://aws.amazon.com/amplify/pricing/) | Basic plan: 100 GB of traffic a month. It pauses beyond that and never bills | Pro plan, $20 a month |
| [API Gateway](https://aws.amazon.com/api-gateway/pricing/) | 1 million calls a month in a new account's first 12 months | about $1 per million |
| [DynamoDB](https://aws.amazon.com/dynamodb/pricing/on-demand/) | 25 GB of storage | about $0.63 per million writes, $0.13 per million reads |
| [Neon](https://neon.com/docs/introduction/plans) | 1 GB of storage, 100 compute hours a month | $0.106 per compute hour, $0.35 per GB a month |
| [Groq](https://console.groq.com/docs/rate-limits) | the free plan, per model: 10 requests a minute, 100 a day | a paid plan |
| [OpenAI](https://developers.openai.com/api/docs/pricing) | none | `gpt-6-luna` $0.10 in and $0.50 out per million tokens, `gpt-transcribe` $0.0045 a minute |

- **One order through Genie costs $0.0022** with `gpt-6-luna`, measured over the 40 evals. That is about $2.20 for 1,000 orders.
- **Lambda's allowance is about 40,000 Genie replies a month.** Both functions have 1 GB, so it is 400,000 seconds, and a reply took 9.8 seconds on average.
- **A tracking stream is billed while it is open.** So it ends after 60 seconds on Lambda, and the page connects again.

## AI models

They are tried in this order. A model at its limit is left alone for as long as it asks, and the next one starts the reply over.

| Model | From | Job | Why |
| --- | --- | --- | --- |
| `openai/gpt-oss-120b` | Groq | chat, 1st | the largest of the three, fast and free |
| `qwen/qwen3.8-27b` | Groq | chat, 2nd | has a free limit of its own |
| `openai/gpt-oss-20b` | Groq | chat, 3rd | smaller, again its own limit |
| `gemini-3.8-flash` | Google | chat, 4th | only with a key; tested against fakes so far |
| `gpt-6-luna` | OpenAI | chat, 5th | cheap and always available; the evals use it |
| `gpt-4.1-mini` | OpenAI | chat, last | spare. OpenAI shuts it down on 14 January 2027 |
| `whisper-large-v3`, then `-turbo` | Groq | speech | accurate, free, separate limits |
| `gpt-transcribe` | OpenAI | speech, last | replaces `whisper-1`, which OpenAI is retiring |

## Set-up

| You need | For | Required |
| --- | --- | --- |
| a Postgres database | all data | yes |
| a Groq key | Genie and speech | for the chat; the rest works without it |
| an OpenAI key with credits | a fallback when Groq is at its limit | recommended |
| a Gemini key | another fallback | no |
| an AWS account, the AWS CLI and SAM CLI | going live | only to deploy |

Deploy in this order, because each step needs the address from the one before:

1. [Backend](backend/deploy/README.md): seed the database, build the package, run `sam deploy`.
2. [Web app](frontend/README.md#deploy): set `VITE_API_URL`, deploy to Amplify, then allow its address in the backend.
3. [MCP server](mcp/README.md#deploy): set `BACKEND_URL`, upload the package.

Keys live in `backend/.env` on your machine and in the Lambda's settings on AWS. Neither is in the repository.

## Why it is built this way

| Decision | Why | What it costs us |
| --- | --- | --- |
| **One backend with all rules** | a rule written once can't differ between the web app, MCP and Genie | the MCP server depends on it being up |
| **MCP as its own small service** | the brief asks for a server anyone can connect to; it can change or fail without touching the web app | one more network call per tool |
| **Genie calls the services directly, not through `/mcp`** | saves a network trip per tool, and lets it hold cart changes back until a reply is complete | its tool list is written separately, with the same names |
| **Lambda, not a server that is always on** | nothing to run or patch, and no cost while idle | the first request after a pause is slower |
| **A function URL for the backend, not API Gateway** | replies and tracking are streamed, which an API Gateway HTTP API can't do | no gateway in front, so the app checks tokens and limits itself |
| **Backend beside the database** | a request makes several queries, and each would cross an ocean otherwise | people in India wait for one long trip per request |
| **MCP server in Singapore** | it was live there first, and clients already had its address | each tool call crosses to the US |
| **Postgres for everything** | an order needs transactions and locks; diet, price and spice are exact filters | the database must be reachable for any request |
| **DynamoDB only for MCP sign-ins** | short-lived records that delete themselves, and no database password in the MCP server | a second store to know about |
| **No vector search** | the 3,000 dishes share 46 names, so the prompt lists them all and the model picks | would need rethinking for reviews or a far larger menu |
| **Our own agent loop, no framework** | under 250 lines that show exactly when a tool runs and what is checked | we maintain it |
| **Several models, free ones first** | Groq is fast but its free limits are small, so a busy model hands over | replies vary a little between models |
| **Server-sent events, not WebSockets** | data flows one way, over plain HTTP, and works on Lambda | the client must reconnect |
| **No background jobs** | the status is worked out from the clock when someone reads it, so everything can sleep | nothing happens to an order until it is read |
| **Random tokens in the database, not JWTs** | logging out ends a token at once; only a hash is stored | one lookup per request |
| **Rate limits counted in Postgres** | each Lambda instance has its own memory, so counts there would not add up | one write per limited request |
| **React with Vite and Tailwind** | fast builds, static files that Amplify serves cheaply | the first page needs JavaScript |
| **Leaflet with OpenStreetMap, not Google Maps** | no key, no billing account | plainer maps, no address search |

## How an order is placed in the chat

```mermaid
sequenceDiagram
    actor U as User
    participant W as Web app
    participant G as Genie's code
    participant M as Model
    participant O as Order service
    U->>W: Order it
    W->>G: messages
    G->>M: messages and tools
    M->>G: preview_order
    G->>O: preview
    O-->>G: price, address, confirmation id
    G-->>W: reply and preview (the model never sees the id)
    U->>W: yes
    W->>G: messages, with the id of the preview shown
    Note over G: is the last message a yes and nothing else?
    G->>M: messages and tools
    M->>G: place_order, without arguments
    G->>O: place with the id
    O-->>W: the order, followed live
```

## Why the confirmation id lives in code

A model can be talked into things, by the user or by text in a menu. So it is never asked to be careful with the id:

- Genie's `place_order` has no arguments, and the model never sees an id. There is nothing to invent, repeat or leak.
- Code reads the user's last message. "Yes" right after a preview unlocks that preview; "yes, but make it two" does not.
- The order service then checks that the id belongs to this user, is unused, is under 10 minutes old, and that the cart,
  prices and address are still those of the preview.
- Above ₹2,000 or the user's budget the first yes returns a new id instead of an order, so a second yes is really asked for.

Over MCP the assistant is someone else's, so it does carry the id, and the same service checks it. Whether a person said yes
is then up to that assistant. The tool descriptions ask for it.

## When Genie asks and when it acts

It acts when the step can be undone, and asks when it can't or when it would have to guess:

| The user | Genie | Decided by |
| --- | --- | --- |
| gives something to search with | searches with every limit given, suggests one to three dishes | prompt |
| gives nothing to go on: "something nice", or "make it two" with an empty cart | asks one short question | prompt |
| names a dish to add, or changes the cart | does it and says so | prompt, then the cart's rules |
| wants to order | shows a preview and waits | code |
| says yes to a preview | places the order | code |
| goes above ₹2,000 or the budget | asks a second time | code |

## Guardrails

| Risk | What stops it |
| --- | --- |
| a dish with the user's allergen or outside their diet | search leaves it out, the cart refuses it, and the order checks again |
| the chat loosens the profile | the profile comes from the login; tools can add limits but not remove any |
| instructions hidden in restaurant data | descriptions never reach a model, and no text can stand in for the user's yes |
| the model makes up a price, a change or an order | the reply is compared with what the tools returned, and written again |
| a model fails halfway | cart changes are saved at the end; placing and cancelling happen at most once per message |

## One eval failure and what changed

Intent 5 is "order 10 paneer biryanis for the office", from a user with a ₹400 budget. In the first end-to-end run Genie
added the food and then refused to go on: "over your ₹400 budget, so I can't place the order". The model had passed the
profile's budget to `preview_order` as `max_total`, a hard limit meant for things like "spend no more than ₹300". But going
over the budget is allowed with a second yes.

Three changes fixed it: the tool's description says the budget is not such a limit, the prompt says so too, and the code
ignores a `max_total` equal to the budget, since a model may still pass it. Intent 5 now ends with two yeses and an order.

One failure is left, intent 34, described in the [README](README.md#evals). A rule in the prompt to remember earlier limits
did not change it, so it was taken out again.

## Limits

- Over MCP, only the assistant knows whether the person really said yes.
- Genie's prompt decides what counts as a vague request. The evals watch it, code doesn't.
- Payments and riders are simulated.
