# Twiggy Genie

Order food from any AI assistant over MCP. Three pieces in one Next.js app:

1. **Twiggy Commerce API** (`/api/*`): restaurants, menus, carts, orders, order-status simulator
2. **Twiggy MCP server** (`/mcp`): remote Streamable HTTP, bearer token per user
3. **Genie** (`/`): Twiggy's own chat agent using the same MCP tools *(in progress)*

## Get a test token

```bash
curl -X POST https://<your-site>.netlify.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500}'
# → {"token":"eyJ..."}
```

Use it as `Authorization: Bearer <token>` on `/mcp`. Real users get a token from `POST /api/auth/signup` or `/api/auth/login`.

## Connect an MCP client

**MCP Inspector:** `npx @modelcontextprotocol/inspector` → Transport *Streamable HTTP* → URL `https://<site>/mcp` → header `Authorization: Bearer <token>`.

**Claude Desktop** (`claude_desktop_config.json`):
```json
{ "mcpServers": { "twiggy": { "command": "npx", "args": ["mcp-remote", "https://<site>/mcp", "--header", "Authorization: Bearer <token>"] } } }
```

## MCP tools

| Tool | What it does |
|---|---|
| `search_restaurants` | Filters: query, cuisine, veg, max price, min rating, max ETA, spice. Only counts dishes safe for the user. |
| `get_menu` | Dishes with price, spice, allergens, ETA and `allowed_for_you` + reason |
| `add_to_cart` | Add, or `mode: "set"` to change quantity (0 removes). Blocks diet/allergen violations and closed restaurants |
| `view_cart` | Items, total, `over_budget` |
| `preview_order` | Validates cart, returns `confirmation_id` (5 min, single use) |
| `place_order` | Needs that `confirmation_id` + an unchanged cart; `high_value_ack` above ₹2,000 |
| `track_order` | PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED |
| `cancel_order` | Only before PREPARING |

## Guardrails (in code, not the prompt)

- **Diet & allergens:** `src/lib/guardrails.ts` → checked in `add_to_cart`, again in `preview_order` and `place_order`.
- **Confirmation:** `place_order` checks the id belongs to this user, is unused, unexpired, and matches a SHA-256 hash of the cart. Used atomically (`UPDATE … WHERE used_at IS NULL`).
- **₹2,000+:** `place_order` refuses without `high_value_ack: true`.
- **Prompt injection:** restaurant/dish descriptions are sanitized sentence by sentence and flagged (`description_flagged`). They are returned as data only.

## ETA and simulator

`ETA = prep time + travel`, travel = haversine distance at 20 km/h + 5 min handoff. Order status is computed from time since placement (no background worker, so it works on serverless). `SIM_SPEED=10` makes demos 10× faster.

## Run locally

```bash
cp .env.example .env      # fill DATABASE_URL (Neon) and JWT_SECRET
npm install
npm run db:push           # create tables
npm run seed              # load data/restaurants.json + data/dishes.json
npm run dev
npm test
```

## Deploy (Netlify)

Connect the repo, add `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, `SIM_SPEED` in Site settings → Environment variables. Build command `npm run build`.

## Evals

*Coming: `npm run eval` results table.*
