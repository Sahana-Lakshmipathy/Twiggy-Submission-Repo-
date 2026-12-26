# Architecture

```mermaid
flowchart LR
    person([Person]) --> web[Web app<br>React on Amplify]
    assistant([Claude or another<br>MCP client]) --> mcp[MCP server<br>Lambda, ap-southeast-1]
    web -- "REST and SSE" --> api
    mcp -- "REST, with the user's token" --> api
    subgraph backend [Backend, one Lambda in us-east-1]
        api[Commerce API] --> rules[Guardrails and orders]
        genie[Genie] --> rules
        api --> genie
    end
    rules --> db[(Neon Postgres)]
    genie --> models[Groq, then OpenAI]
```

The rules exist once, in the backend. The web app, the MCP server and Genie are three ways in, and none of them can skip a
rule or see another user's data. A person has one cart and one list of orders across all three.

## Parts

| Part | Does | Keeps |
| --- | --- | --- |
| [backend](backend/README.md) | accounts, catalogue, cart, orders, delivery simulator, Genie | everything, in Postgres |
| [mcp](mcp/README.md) | ten typed tools over Streamable HTTP, and the OAuth sign-in for Claude | open sign-ins, for 5 minutes |
| [frontend](frontend/README.md) | browse, cart, checkout, live tracking, the chat | the login token and the open chat |

Genie runs inside the backend and calls the same services as the API routes. Its tools have the MCP server's names and
rules, with one more, `search_dishes`, to compare dishes across restaurants. Calling them in-process rather than through
`/mcp` saves a network trip per call, and lets Genie hold its cart changes back until a reply is complete.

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

## Choices

- **Postgres and no other store.** Orders need transactions, and dishes are filtered by exact fields. The 3,000 dishes share
  46 names, so the prompt lists them all and vectors would add nothing.
- **No background jobs.** An order's status is worked out from the clock when someone reads it, so Lambda can sleep.
- **Several models.** Groq's free plan is fast but small, so a busy model hands over to the next, down to `gpt-6-luna`.
- **Two regions.** The backend sits beside the database because each request makes several queries.

## Limits

- Over MCP, only the assistant knows whether the person really said yes.
- Genie's prompt decides what counts as a vague request. The evals watch it, code doesn't.
- Payments and riders are simulated.
