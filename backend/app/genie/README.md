# Genie

The chat assistant. It looks food up, suggests it, and adds a dish to the cart when asked. It cannot
remove from the cart, order or pay: the user does that.

| Input | Logic | Output |
| --- | --- | --- |
| the user's profile (from the login) and the last messages | a model picks tools, the tools read the database, the model writes the answer | server-sent events |

## The route

```
POST /api/chat
{"messages": [{"role": "user", "content": "Something spicy under 300"}]}
```

An assistant message can carry `"dish_ids": ["D0123"]`, the cards shown with it, so "add it" needs no new search.

Add `"model": "gpt-6-luna"` to have only that model answer, with no other stepping in. `GET /api/chat/models` lists the
names. An unknown one answers 422 `unknown_model`.

| Event | Data |
| --- | --- |
| `status` | `{"text": "Searching dishes"}`, one per step. Text sent before it is not the answer |
| `tool` | `{"name": "search_dishes", "label": "Searching dishes", "arguments": {"max_price": 300}, "summary": "6 dishes found"}`, after each lookup that ran. The data itself is not sent |
| `text` | `{"text": "Pav "}`, the reply as it is written |
| `done` | `{"reply", "dishes", "tool_calls", "model", "prompt"}`; `dishes` have the fields of `GET /api/dishes`, `tool_calls` are the `tool` events of the model that answered |
| `error` | `{"code": "genie_busy", "message"}` when every model that may answer is at its limit or fails, or the cart's own code, such as `restaurant_closed`, when it refused what was to be added |

Without a model configured the route answers 503 `genie_offline`.

## Files

| File | What it does |
| --- | --- |
| `llm.py` | one `Model.stream()` for every provider: Groq, Gemini, Gemini on Vertex AI and OpenAI |
| `tools.py` | `search_dishes`, `search_restaurants`, `get_menu`, `get_cart`, `add_to_cart` |
| `agent.py` | the loop: model, tools, answer, and the next model when one is busy |
| `grounding.py` | finds prices in a reply that no tool returned, and dishes it says it added but did not |
| `prompt.py`, `prompts/` | the system prompt, one file per version |

## Models

They are tried in order: each of `TWIGGY_GROQ_MODELS`, then Gemini, then each of
`TWIGGY_OPENAI_MODELS`. A rate-limited model (429) is left alone for as long
as it asks, and the next one starts the reply over. Groq's free plan allows 100 requests a day and 8,000 tokens a minute
for each model, and a reply takes about two requests.

Gemini needs either `GEMINI_API_KEY`, or for Vertex AI `TWIGGY_VERTEX_PROJECT` and a Google sign-in on the machine
(`gcloud auth application-default login`), because Vertex AI does not take API keys here. The Gemini path is tested
against fakes only until there is an account to try it with.

OpenAI needs `OPENAI_API_KEY` and an account with credits: neither model is on its free tier. `gpt-6-luna` costs $0.10 per
million tokens in and $0.50 out. `gpt-4.1-mini` costs $0.40 and $1.60, and OpenAI shuts it down on 14 January 2027. Luna
runs without reasoning, because OpenAI's chat format allows tools only that way.

## Why tools and not vectors

The data is structured: price, spice, allergens and open or closed are exact filters, and a vector search can only guess
at them. The 3,000 dishes also share 46 names, so the prompt lists them all and the model itself turns "something light"
into names. Vectors would pay off with free text such as reviews.

## Adding to the cart

`add_to_cart` only notes the dish and the quantity. `Toolbox.fill_cart` writes them all in one go when the reply is
complete, with the cart's own checks: open, in range, diet, allergies and quantity. So a reply that fails halfway and
starts over with the next model never adds a dish twice. Only a dish that a tool found in this reply, or that was
suggested earlier and still fits the profile, can be added.

## Safety

- The profile comes from the login. The model cannot read or change whose data it sees, and search always applies the
  diet and allergies. The model can add limits, never remove them.
- Every tool runs in a read-only transaction, so the database itself refuses a write. The one write is `fill_cart`.
- Only dishes a tool returned become cards. Names, prices and times on a card come from the database.
- A reply with a price that no tool returned, or that says it added a dish when it did not, is written again.
- Restaurant descriptions, where the prompt injections are, are never shown to the model.
- The model gets the city, diet, allergies and budget. It does not get the name, email or address.

Not covered yet: wording other than prices is only guided by the prompt, so a small model can still describe a dish
loosely.

## Changing the prompt

Copy the newest file in `prompts/` to the next number, edit it, and set `TWIGGY_GENIE_PROMPT` or the default in
`config.py`. Compare versions with the sample intents:

```bash
../.venv/Scripts/python -m evals.run --ids 1 3 5 --prompt v2
../.venv/Scripts/python -m evals.run --ids 1 3 5 --model gpt-6-luna   # one model, no fallback
../.venv/Scripts/python -m evals.run
```

A run of 25 or more is saved in `evals/results`. It makes real model calls and new evaluation accounts.

| Version | Change |
| --- | --- |
| v1 | first version |
| v2 | full sentences that say why a dish fits |
| v3 | no made-up claims, never offers to relax an allergy, totals for several people, example replies |
| v4 | adds dishes to the cart when asked |
