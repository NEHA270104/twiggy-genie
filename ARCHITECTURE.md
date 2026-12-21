# Architecture

```
          Claude Desktop / Cursor / MCP Inspector                 Browser (Genie UI)
                         │  Streamable HTTP + Bearer                      │  POST /api/chat (Bearer)
                         ▼                                                ▼
                 app/mcp/route.ts                               app/api/chat/route.ts
        verify JWT → new McpServer per request           streamText (Gemini) + tool loop (≤8 steps)
                         │                                                │
                         │                               src/agent/genie.ts: MCP Client ──InMemoryTransport──┐
                         ▼                                                                                   ▼
                              src/mcp/server.ts  — the SAME 8 MCP tools, zod input/output schemas
                                                   │
                                                   ▼
                              src/lib/commerce.ts — search, menu, cart, preview, place, track, cancel
                               ├─ src/lib/guardrails.ts  diet, allergens, ₹2,000 limit, injection filter
                               ├─ src/lib/geo.ts         ETA = prep + travel, opening hours (IST)
                               └─ src/lib/simulator.ts   order status derived from time
                                                   │
                                                   ▼
                                  Neon Postgres via Drizzle (src/db/schema.ts)
```

One Next.js app on Netlify holds all three pieces. The REST API (`app/api/*`) and the MCP server are thin wrappers over the same service layer (`src/lib/commerce.ts`), so every rule holds for every client.

## Data model

| Table | Purpose |
|---|---|
| `users` | profile: city, address, diet (`veg/jain/eggetarian/nonveg`), allergens[], default budget; `is_eval` for test users |
| `restaurants` | seeded from the dataset; `is_open`, `opens_at`/`closes_at` (handles past-midnight hours) |
| `dishes` | `diet_type`, `jain_friendly`, `spice_level`, `allergens[]`, `price`, `prep_time_min` |
| `cart_items` | (user, dish) → quantity; one restaurant per cart |
| `confirmations` | issued by `preview_order`: id, user, SHA-256 cart hash, total, `expires_at` (5 min), `used_at` |
| `orders` | items snapshot (jsonb), total, prep/ETA, `placed_at`, `cancelled_at` |

Every cart, confirmation and order query filters by the user id taken from the verified token, so per-user isolation lives in the data layer.

## Auth

- Users sign up / log in → HS256 JWT (7 days). `POST /api/eval/token` creates a fresh user from a profile and returns a 1-day token (the brief's test contract).
- `/mcp` rejects requests without a valid bearer (401). The user id goes into `authInfo` and every tool loads the user from it.
- Genie runs server-side after the web app authenticates the user, and talks to the MCP server in-process with that user id fixed.

## Why the confirmation id lives in code

A prompt can be ignored, overridden by an injected description, or misread by a weaker model. So `place_order` itself refuses unless:

1. the `confirmation_id` exists **and belongs to this user**,
2. it is **unused** and **not expired** (5 min),
3. the cart's SHA-256 hash still matches the previewed cart (no swapping items after "yes"),
4. the restaurant is open and every item still passes diet/allergen checks,
5. for totals above ₹2,000, `high_value_ack: true` is passed.

It is consumed atomically (`UPDATE … SET used_at = now() WHERE id = ? AND used_at IS NULL RETURNING`), so two parallel calls can't both order. Genie adds one more check in code: `place_order` only runs if the user's latest message is a "yes" (English or Hinglish).

## Guardrails (code, not prompt)

| Risk | Where it is enforced |
|---|---|
| Allergen in cart | `add_to_cart` rejects; re-checked in `preview_order` and `place_order` (allergen synonyms normalised: peanuts→peanut, nuts→tree_nut, prawns→shellfish) |
| Diet broken | same path; `jain` = veg + jain-friendly, `eggetarian` = veg or egg |
| Big order | `place_order` needs `high_value_ack` above ₹2,000 |
| Closed restaurant | `add_to_cart`, `preview_order`, `place_order` |
| Prompt injection in restaurant/dish text | descriptions are split into sentences; any sentence matching instruction patterns is removed and `description_flagged: true` is set. Text is returned as data only; tool descriptions and the system prompt mark it untrusted |
| Cross-user access | every query scoped by token user id; order ids validated as UUID |

## Ask vs act (Genie)

Genie acts with sensible defaults whenever the request has a food signal (dish, cuisine, mood like spicy/light/sweet, a meal, a restaurant). It asks **one** clarifying question only when there is no food signal ("something nice") or the request refers to something that doesn't exist ("make it two" with an empty cart). The current cart and recent orders are put in the system prompt so it can tell the two apart. Ordering always goes search → menu → add → **preview → wait for yes → place**.

## ETA and order lifecycle

- `ETA = prep time + travel`, travel = haversine(user, restaurant) at 20 km/h + 5 min handoff. Users without a pin use their city's centre (mean of its restaurants).
- Status is **computed from time since placement**, so no background worker is needed on serverless: PLACED (0–1 min) → ACCEPTED (1–2) → PREPARING (until prep done) → OUT_FOR_DELIVERY (until ETA) → DELIVERED. `SIM_SPEED` speeds it up for demos. Cancel is allowed before PREPARING.

## Trade-offs

- **Stateless MCP** (new server per request, JSON responses): works on Netlify Functions; no server-push notifications. Live tracking in the UI polls every 5 s.
- **Regex injection filter**: cheap and deterministic, and backed by the code guardrails, so a missed pattern still can't add an allergen or skip confirmation.
- **Single restaurant per cart**, like most delivery apps; switching asks the user first (`replace_cart`).
