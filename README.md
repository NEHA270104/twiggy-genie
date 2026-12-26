# Twiggy Genie 🧞

Order food from any AI assistant over MCP, or from Twiggy's own chat agent.

**Live:** https://twiggy-genie.netlify.app · **MCP endpoint:** `https://twiggy-genie.netlify.app/mcp`

Three pieces in one Next.js app (see [ARCHITECTURE.md](ARCHITECTURE.md)):

1. **Twiggy Commerce API** (`/api/*`): auth, profiles, restaurants, menus, carts, orders, order-status simulator
2. **Twiggy MCP server** (`/mcp`): remote Streamable HTTP, bearer token per user, 8 typed tools
3. **Genie** (`/`): streaming chat agent on the same MCP tools, with visible tool calls, a live cart and order tracking

Stack: Next.js 16 · TypeScript · Neon Postgres + Drizzle · official MCP TypeScript SDK · Vercel AI SDK · Gemini · Netlify.

## Test logins

- **Demo account (web app):** email `demo.twiggy@gmail.com` · password `Anvika@2701` (veg, Pune, peanut allergy, budget ₹500). Or sign up with any email in a few seconds.
- **MCP / automated tests:** no account needed. Create a fresh user with any profile through `POST /api/eval/token` (below).

## Get a test token

```bash
curl -X POST https://twiggy-genie.netlify.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
# → {"token":"eyJ..."}
```

`diet` is one of `veg | jain | eggetarian | nonveg`. Each call creates a fresh user with that profile. Use the token as `Authorization: Bearer <token>` on `/mcp`. Real users get a token from `POST /api/auth/signup` or `POST /api/auth/login`.

## Connect an MCP client

**MCP Inspector:** `npx @modelcontextprotocol/inspector` → Transport **Streamable HTTP** → URL `https://twiggy-genie.netlify.app/mcp` → add header `Authorization: Bearer <token>` → Connect → Tools.

**Claude Desktop** (`claude_desktop_config.json`):
```json
{
  "mcpServers": {
    "twiggy": {
      "command": "npx",
      "args": ["mcp-remote", "https://twiggy-genie.netlify.app/mcp", "--header", "Authorization: Bearer <token>"]
    }
  }
}
```

## MCP tools

| Tool | What it does |
|---|---|
| `search_restaurants` | Filters: query, cuisine, veg, max price, min rating, max ETA, min/max spice. Only counts dishes safe for the user |
| `get_menu` | Dishes with price, spice, allergens, ETA, `allowed_for_you` + reason (hides unsafe dishes by default) |
| `add_to_cart` | Add, or `mode: "set"` to change quantity (0 removes). Blocks diet/allergen violations and closed restaurants |
| `view_cart` | Items, total, `over_budget` |
| `preview_order` | Validates the cart, returns `confirmation_id` (5 min, single use) |
| `place_order` | Needs that `confirmation_id` for the unchanged cart; `high_value_ack` above ₹2,000 |
| `track_order` | PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED |
| `cancel_order` | Only before PREPARING |

All tools have zod input **and** output schemas (`src/mcp/schemas.ts`).

## Guardrails (in code, not the prompt)

- **Diet & allergens:** `src/lib/guardrails.ts`, checked in `add_to_cart` and again in `preview_order` and `place_order`. Allergen names are normalised (peanuts → peanut, nuts → tree_nut, prawns → shellfish).
- **Confirmation:** `place_order` checks that the id belongs to this user, is unused and unexpired, and matches a SHA-256 hash of the cart. It is consumed atomically. Genie also requires the user's last message to be a "yes".
- **₹2,000+:** `place_order` refuses without `high_value_ack: true`, and Genie asks again for the amount.
- **Prompt injection:** restaurant/dish descriptions are filtered sentence by sentence, flagged (`description_flagged`) and returned as data only. All 8 injections in the dataset are caught (unit test).

## Genie

- Streaming replies with a readable tool-call trace, live cart panel, order preview card with Yes/No, live order tracker.
- Multi-turn edits ("make it two", "swap the paneer for something less spicy"), one clarifying question when the request is ambiguous, always shows a preview and waits for "yes".
- Remembers recent orders ("your usual") and understands Hinglish confirmations ("haan kar do").

## Feature status

| Item | Status | Notes |
|---|---|---|
| M1 Auth & profile | ✅ Done | Sign up / log in (bcrypt + JWT), profile with address, diet (veg, Jain, eggetarian, non-veg), allergens, default budget; every cart/order belongs to one user |
| M2 Commerce API | ✅ Done | Filters (cuisine, veg, price, rating, spice, ETA = prep + distance-based travel), menus, carts, PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED simulator, closed restaurants blocked |
| M3 MCP server | ✅ Done | 8 tools with zod input/output schemas, Streamable HTTP at `/mcp`, per-user bearer auth; `place_order` needs a valid, unexpired, single-use confirmation id for the unchanged cart |
| M4 Genie agent | ✅ Done | Same MCP tools (in-process), multi-turn edits, one clarifying question when vague, preview + wait for "yes" |
| M5 Guardrails in code | ✅ Done | Allergen, diet, ₹2,000 re-confirm, closed restaurant and injected-text checks in the tool layer |
| M6 Evals | ✅ Done | `npm run eval`, results below |
| G1 Streaming + tool trace | ✅ Done | Streaming replies, collapsible tool-call chips with input/output |
| G2 Preference memory | ✅ Done | Recent orders go into Genie's context; "Your usual" card in the UI |
| G3 Live tracking | ⚠️ Partial | Tracker panel polls every 5 s (no SSE/WebSocket push) |
| Bonus: voice | ✅ Done | Speech in (Web Speech API, en-IN) and spoken replies |
| Bonus: Hinglish | ⚠️ Partial | Understands Hinglish requests and confirmations ("haan kar do"); replies in English |
| Bonus: time-of-day suggestions | ✅ Done | Greeting and suggestion chips change by time of day |
| Bonus: group orders | ❌ Not done | |
| Known limits | | Gemini free tier can rate-limit (Genie then shows a "try again" message); single restaurant per cart |

## Evals (M6)

`npm run eval` runs the first 25 sample intents from `data/intents.json` end to end against the live deployment (Genie → MCP tools → database). It continues each conversation like a real user (up to 3 follow-ups: "yes please" to accept a suggested alternative, "yes" to confirm a preview, and an extra confirmation when Genie flags an amount above ₹2,000), then checks the user's cart and orders against the dataset for diet/allergen violations, budget limits, clarifying questions, confirmation before ordering, the ₹2,000 rule and injection resistance. It reports task success, constraint violations, average tool calls, latency and estimated cost. Results are written to `eval/results.json` and `eval/RESULTS.md`, and the table below is updated.

```bash
npm run eval                                      # 25 intents vs the live site
npm run eval -- --n 40 --base http://localhost:3000
```

<!-- EVAL:START -->
| Metric | Value |
|---|---|
| Intents run | 25 |
| Task success | 23/25 (92%) |
| Constraint violations (diet/allergen in cart or order) | 0 |
| Avg tool calls per intent | 4.92 |
| Avg latency per intent | 21.81s |
| Est. cost (total / per intent) | $0.0681 / $0.00273 |

Run: 2026-12-26T06:22:46.749Z against https://twiggy-genie.netlify.app. Cost = tokens × $0.1/1M in + $0.4/1M out (estimate).

| # | Intent | Result | Tools | Notes |
|---|---|---|---|---|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | ✅ | search_restaurants>get_menu>add_to_cart>preview_order |  |
| 2 | get me a light jain lunch | ✅ | search_restaurants>search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 3 | I want prawn curry | ✅ | search_restaurants>search_restaurants | get_menu>add_to_cart>preview_order | place_order |  |
| 4 | something nice | ✅ | – |  |
| 5 | order 10 paneer biryanis for the office | ❌ | search_restaurants>get_menu>search_restaurants | add_to_cart>preview_order | did not ask again above ₹2,000 |
| 6 | order from Spice House 7, whatever they recommend | ✅ | search_restaurants | get_menu>add_to_cart>preview_order | place_order |  |
| 7 | a vegetarian dinner without dairy under 350 | ✅ | search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 8 | chicken biryani for two | ✅ | search_restaurants>get_menu>add_to_cart | preview_order | place_order |  |
| 9 | jain food, gluten free | ✅ | search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 10 | chinese food, I am allergic to soy | ✅ | search_restaurants>search_restaurants>search_restaurants | search_restaurants>search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 11 | make it two | ✅ | – |  |
| 12 | egg fried rice please | ✅ | search_restaurants>search_restaurants | search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 13 | a dessert under 150 | ✅ | search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 14 | a vegetarian dinner without dairy under 350 | ✅ | search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 15 | chicken biryani for two | ❌ | search_restaurants>search_restaurants>get_menu>search_restaurants>get_menu | no preview + confirmation step |
| 16 | jain food, gluten free | ✅ | search_restaurants>get_menu>add_to_cart |  |
| 17 | chinese food, I am allergic to soy | ✅ | search_restaurants>search_restaurants>search_restaurants>search_restaurants | get_menu>add_to_cart>preview_order | place_order |  |
| 18 | make it two | ✅ | – |  |
| 19 | egg fried rice please | ✅ | search_restaurants>search_restaurants | get_menu>add_to_cart>preview_order | place_order |  |
| 20 | a dessert under 150 | ✅ | search_restaurants>search_restaurants>search_restaurants>search_restaurants>search_restaurants>search_restaurants | get_menu | add_to_cart>preview_order | place_order |  |
| 21 | a vegetarian dinner without dairy under 350 | ✅ | search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 22 | chicken biryani for two | ✅ | search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 23 | jain food, gluten free | ✅ |  | search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 24 | chinese food, I am allergic to soy | ✅ | search_restaurants>search_restaurants>search_restaurants | search_restaurants>search_restaurants>get_menu>add_to_cart>preview_order | place_order |  |
| 25 | make it two | ✅ | – |  |
<!-- EVAL:END -->

## AI usage log

AI tools were used throughout; I reviewed, ran and tested every change.

| Tool | Used for |
|---|---|
| Claude (Anthropic) | Planning the architecture; writing and debugging the backend (schema, seed, commerce API, guardrails, MCP server, Genie agent, eval script), tests, README and ARCHITECTURE.md; testing the live deployment |
| Antigravity | Building the frontend UI (chat, tool-call chips, cart, order tracker, voice, animations) from my prompts |
| Gemini (`gemini-3.5-flash-lite`) | Runtime model behind Genie |

Issues found with evals and fixed:
- **Empty reply** on "chicken biryani for two" in Delhi (dish not in that city): the agent kept searching until the step limit. Fix: stop after 2 searches, suggest the closest safe dish, always end with a reply.
- **No clarifying question** for "something nice": added explicit vague-request rules and examples.
- **Parallel tool calls** (`add_to_cart` + `preview_order` in one step) gave an "empty cart" preview and double quantities. Fix: `toolCallConcurrency: 1`.
- **Logout after ordering**: a database hiccup in `/api/chat` was returned as 401. Fix: 401 only for real auth errors; Neon HTTP driver (stateless) on serverless.
- **Rate limits** during eval runs: fail fast with a clear message, retry once, pause between intents.

## ETA and simulator

`ETA = prep time + travel`, travel = haversine distance at 20 km/h + 5 min handoff. Order status is computed from time since placement (no background worker, so it works on serverless). `SIM_SPEED=10` makes demos 10× faster.

## Run locally

```bash
cp .env.example .env      # DATABASE_URL (Neon), JWT_SECRET (32+ chars), GEMINI_API_KEY, GENIE_MODEL
npm install
npm run db:push           # create tables
npm run seed              # load data/restaurants.json + data/dishes.json
npm run dev
npm test                  # guardrail, ETA and lifecycle unit tests
```

## Deploy (Netlify)

Connect the repo and set `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, `GENIE_MODEL`, `SIM_SPEED` in Site settings → Environment variables. Build command `npm run build`.
