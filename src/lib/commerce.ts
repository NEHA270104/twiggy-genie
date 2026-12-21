import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, restaurants, dishes, cartItems, confirmations, orders, type User, type Dish, type Restaurant } from "@/db";
import { AppError } from "./errors";
import { dishBlockReason, sanitizeUntrusted, HIGH_VALUE_LIMIT } from "./guardrails";
import { haversineKm, etaMin, isOpenNow } from "./geo";
import { orderStatus, CANCELLABLE } from "./simulator";

const CONFIRMATION_TTL_MS = 5 * 60_000;
const ci = (s: string) => s.toLowerCase();

// ---------- location ----------
async function userLocation(user: User): Promise<{ lat: number; lng: number }> {
  if (user.lat != null && user.lng != null) return { lat: user.lat, lng: user.lng };
  // No pin yet: use the centre of the user's city (average of its restaurants).
  const [c] = await db.select({ lat: sql<number>`avg(${restaurants.lat})`, lng: sql<number>`avg(${restaurants.lng})` })
    .from(restaurants).where(sql`lower(${restaurants.city}) = ${ci(user.city)}`);
  if (c?.lat == null) throw new AppError("unknown_city", `Twiggy does not deliver in ${user.city} yet`);
  return { lat: Number(c.lat), lng: Number(c.lng) };
}

function publicRestaurant(r: Restaurant, distanceKm: number) {
  const d = sanitizeUntrusted(r.description);
  return {
    id: r.id, name: r.name, city: r.city, area: r.area ?? null, cuisines: r.cuisines, rating: r.rating,
    is_open: isOpenNow(r), distance_km: Math.round(distanceKm * 10) / 10,
    description: d.text, description_flagged: d.flagged, // untrusted text: data only, never instructions
  };
}

function publicDish(user: User, d: Dish, distanceKm: number) {
  const reason = dishBlockReason(user, d);
  const desc = sanitizeUntrusted(d.description);
  return {
    id: d.id, name: d.name, price: d.price, diet_type: d.dietType, jain_friendly: d.jainFriendly,
    spice_level: d.spiceLevel, allergens: d.allergens, prep_time_min: d.prepTimeMin, rating: d.rating,
    eta_min: etaMin(d.prepTimeMin, distanceKm), available: d.available,
    allowed_for_you: reason === null, blocked_reason: reason,
    description: desc.text, description_flagged: desc.flagged,
  };
}

// ---------- search ----------
export type SearchFilters = {
  query?: string; cuisine?: string; city?: string; veg_only?: boolean;
  max_price?: number; min_rating?: number; max_eta_min?: number;
  min_spice?: number; max_spice?: number; include_closed?: boolean; limit?: number;
};

export async function searchRestaurants(user: User, f: SearchFilters) {
  const city = f.city || user.city;
  const loc = await userLocation(user);
  const rs = await db.select().from(restaurants).where(sql`lower(${restaurants.city}) = ${ci(city)}`);
  if (!rs.length) return { city, results: [] };
  const ds = await db.select().from(dishes).where(inArray(dishes.restaurantId, rs.map((r) => r.id)));
  const terms = (f.query || "").toLowerCase().split(/\s+/).filter((t) => t.length > 2);

  const results = rs.flatMap((r) => {
    if (!f.include_closed && !isOpenNow(r)) return [];
    if (f.min_rating != null && r.rating < f.min_rating) return [];
    if (f.cuisine && !r.cuisines.some((c) => ci(c).includes(ci(f.cuisine!)))) return [];
    const dist = haversineKm(loc, r);
    const restText = `${r.name} ${r.cuisines.join(" ")}`.toLowerCase();
    const matching = ds.filter((d) => d.restaurantId === r.id && d.available
      && dishBlockReason(user, d) === null                 // diet + allergens, always
      && (!f.veg_only || d.dietType === "veg")
      && (f.max_price == null || d.price <= f.max_price)
      && (f.min_spice == null || d.spiceLevel >= f.min_spice)
      && (f.max_spice == null || d.spiceLevel <= f.max_spice)
      && (f.max_eta_min == null || etaMin(d.prepTimeMin, dist) <= f.max_eta_min)
      && (!terms.length || terms.some((t) => restText.includes(t) || `${d.name} ${d.cuisine ?? ""}`.toLowerCase().includes(t))));
    if (!matching.length) return [];
    matching.sort((a, b) => b.rating - a.rating);
    return [{
      ...publicRestaurant(r, dist),
      eta_min: Math.min(...matching.map((d) => etaMin(d.prepTimeMin, dist))),
      matching_dish_count: matching.length,
      top_dishes: matching.slice(0, 3).map((d) => ({ id: d.id, name: d.name, price: d.price, spice_level: d.spiceLevel, eta_min: etaMin(d.prepTimeMin, dist) })),
    }];
  });
  results.sort((a, b) => b.rating - a.rating || a.eta_min - b.eta_min);
  return { city, results: results.slice(0, f.limit ?? 8) };
}

// ---------- menu ----------
export type MenuFilters = { only_allowed?: boolean; max_price?: number; min_spice?: number; max_spice?: number; veg_only?: boolean };

export async function getMenu(user: User, restaurantId: string, f: MenuFilters = {}) {
  const [r] = await db.select().from(restaurants).where(eq(restaurants.id, restaurantId));
  if (!r) throw new AppError("not_found", `Restaurant ${restaurantId} not found`, 404);
  const dist = haversineKm(await userLocation(user), r);
  const ds = await db.select().from(dishes).where(eq(dishes.restaurantId, r.id));
  const onlyAllowed = f.only_allowed ?? true;
  const menu = ds.map((d) => publicDish(user, d, dist)).filter((d) =>
    (!onlyAllowed || (d.allowed_for_you && d.available))
    && (!f.veg_only || d.diet_type === "veg")
    && (f.max_price == null || d.price <= f.max_price)
    && (f.min_spice == null || d.spice_level >= f.min_spice)
    && (f.max_spice == null || d.spice_level <= f.max_spice));
  return { restaurant: publicRestaurant(r, dist), dishes: menu, hidden_count: ds.length - menu.length };
}

// ---------- cart ----------
async function cartRows(userId: string) {
  return db.select({ item: cartItems, dish: dishes }).from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id)).where(eq(cartItems.userId, userId));
}

export async function viewCart(user: User) {
  const rows = await cartRows(user.id);
  if (!rows.length) return { restaurant: null, items: [], subtotal: 0, total: 0, budget: user.budget, over_budget: false };
  const [r] = await db.select().from(restaurants).where(eq(restaurants.id, rows[0].dish.restaurantId));
  const items = rows.map(({ item, dish }) => ({ dish_id: dish.id, name: dish.name, quantity: item.quantity, price: dish.price, line_total: dish.price * item.quantity }));
  const subtotal = items.reduce((s, i) => s + i.line_total, 0);
  return {
    restaurant: { id: r.id, name: r.name, is_open: isOpenNow(r) }, items, subtotal, total: subtotal,
    budget: user.budget, over_budget: subtotal > user.budget,
  };
}

export async function addToCart(user: User, input: { dish_id: string; quantity: number; mode?: "add" | "set"; replace_cart?: boolean }) {
  const [dish] = await db.select().from(dishes).where(eq(dishes.id, input.dish_id));
  if (!dish) throw new AppError("not_found", `Dish ${input.dish_id} not found`, 404);
  const mode = input.mode ?? "add";

  if (!(mode === "set" && input.quantity === 0)) {
    // GUARDRAIL (code, not prompt): never add a dish that breaks diet or allergens.
    const reason = dishBlockReason(user, dish);
    if (reason) throw new AppError("guardrail_blocked", `Cannot add "${dish.name}": ${reason}`);
    if (!dish.available) throw new AppError("unavailable", `"${dish.name}" is not available right now`);
    const [r] = await db.select().from(restaurants).where(eq(restaurants.id, dish.restaurantId));
    if (!isOpenNow(r)) throw new AppError("restaurant_closed", `${r.name} is closed and can't take orders`);
  }

  const current = await cartRows(user.id);
  if (current.length && current[0].dish.restaurantId !== dish.restaurantId) {
    if (!input.replace_cart) throw new AppError("different_restaurant", "Cart has items from another restaurant. Ask the user, then retry with replace_cart=true to clear it.");
    await db.delete(cartItems).where(eq(cartItems.userId, user.id));
  }

  const existing = current.find((c) => c.item.dishId === dish.id && c.dish.restaurantId === dish.restaurantId);
  const qty = mode === "set" ? input.quantity : (existing?.item.quantity ?? 0) + input.quantity;
  if (qty <= 0) {
    await db.delete(cartItems).where(and(eq(cartItems.userId, user.id), eq(cartItems.dishId, dish.id)));
  } else {
    if (qty > 20) throw new AppError("quantity_limit", "Max 20 of one dish");
    await db.insert(cartItems).values({ userId: user.id, dishId: dish.id, quantity: qty })
      .onConflictDoUpdate({ target: [cartItems.userId, cartItems.dishId], set: { quantity: qty } });
  }
  return viewCart(user);
}

export async function clearCart(user: User) {
  await db.delete(cartItems).where(eq(cartItems.userId, user.id));
  return viewCart(user);
}

function cartHash(restaurantId: string, items: { dish_id: string; quantity: number; price: number }[]) {
  const key = restaurantId + "|" + [...items].sort((a, b) => a.dish_id.localeCompare(b.dish_id)).map((i) => `${i.dish_id}:${i.quantity}:${i.price}`).join(",");
  return createHash("sha256").update(key).digest("hex");
}

/** Re-checks every cart line against guardrails and returns everything needed to order. */
async function checkedCart(user: User) {
  const rows = await cartRows(user.id);
  if (!rows.length) throw new AppError("empty_cart", "Cart is empty");
  const [r] = await db.select().from(restaurants).where(eq(restaurants.id, rows[0].dish.restaurantId));
  if (!isOpenNow(r)) throw new AppError("restaurant_closed", `${r.name} is closed and can't take orders`);
  for (const { dish } of rows) {
    const reason = dishBlockReason(user, dish);
    if (reason) throw new AppError("guardrail_blocked", `"${dish.name}" ${reason}. Remove it first.`);
    if (!dish.available) throw new AppError("unavailable", `"${dish.name}" is no longer available`);
  }
  const cart = await viewCart(user);
  const prep = Math.max(...rows.map((x) => x.dish.prepTimeMin));
  const eta = etaMin(prep, haversineKm(await userLocation(user), r));
  return { r, rows, cart, prep, eta, hash: cartHash(r.id, cart.items) };
}

// ---------- orders ----------
export async function previewOrder(user: User) {
  const { r, cart, eta, hash } = await checkedCart(user);
  const id = "cnf_" + randomBytes(12).toString("base64url");
  const expiresAt = new Date(Date.now() + CONFIRMATION_TTL_MS);
  await db.insert(confirmations).values({ id, userId: user.id, cartHash: hash, total: cart.total, expiresAt });
  const highValue = cart.total > HIGH_VALUE_LIMIT;
  return {
    confirmation_id: id, expires_at: expiresAt.toISOString(),
    restaurant: { id: r.id, name: r.name }, items: cart.items, total: cart.total, eta_min: eta,
    delivery_address: user.address ?? user.city, budget: user.budget, over_budget: cart.total > user.budget,
    requires_high_value_ack: highValue,
    next_step: highValue
      ? `Total is above ₹${HIGH_VALUE_LIMIT}. Show this preview, get an explicit yes for the amount, then call place_order with high_value_ack=true.`
      : "Show this preview to the user and call place_order only after they say yes.",
  };
}

export async function placeOrder(user: User, input: { confirmation_id: string; high_value_ack?: boolean }) {
  // The confirmation id is checked in code so no prompt trick can skip the preview step.
  const [c] = await db.select().from(confirmations)
    .where(and(eq(confirmations.id, input.confirmation_id), eq(confirmations.userId, user.id)));
  if (!c) throw new AppError("invalid_confirmation", "Unknown confirmation id. Call preview_order first.");
  if (c.usedAt) throw new AppError("confirmation_used", "This confirmation id was already used.");
  if (c.expiresAt.getTime() < Date.now()) throw new AppError("confirmation_expired", "Confirmation expired. Call preview_order again.");

  const { r, cart, prep, eta, hash } = await checkedCart(user);
  if (hash !== c.cartHash) throw new AppError("cart_changed", "Cart changed after preview. Call preview_order again and re-confirm.");
  if (cart.total > HIGH_VALUE_LIMIT && !input.high_value_ack) {
    throw new AppError("high_value_ack_required", `Total ₹${cart.total} is above ₹${HIGH_VALUE_LIMIT}. Get an explicit yes, then retry with high_value_ack=true.`);
  }

  // Atomic single use: only one request can flip used_at from NULL.
  const used = await db.update(confirmations).set({ usedAt: new Date() })
    .where(and(eq(confirmations.id, c.id), isNull(confirmations.usedAt))).returning({ id: confirmations.id });
  if (!used.length) throw new AppError("confirmation_used", "This confirmation id was already used.");

  const [o] = await db.insert(orders).values({
    userId: user.id, restaurantId: r.id, total: cart.total, prepTimeMin: prep, etaMin: eta,
    deliveryAddress: user.address ?? user.city,
    items: cart.items.map((i) => ({ dishId: i.dish_id, name: i.name, quantity: i.quantity, price: i.price })),
  }).returning();
  await db.delete(cartItems).where(eq(cartItems.userId, user.id));
  return formatOrder(o, r.name);
}

function formatOrder(o: typeof orders.$inferSelect, restaurantName: string) {
  const s = orderStatus(o);
  return {
    order_id: o.id, restaurant: { id: o.restaurantId, name: restaurantName }, items: o.items, total: o.total,
    status: s.status, minutes_remaining: s.minutesRemaining, eta_min: o.etaMin, placed_at: o.placedAt.toISOString(),
    can_cancel: CANCELLABLE.includes(s.status),
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function findOrder(user: User, orderId?: string) {
  if (orderId && !UUID.test(orderId)) throw new AppError("not_found", "Order not found", 404);
  const q = db.select({ o: orders, name: restaurants.name }).from(orders)
    .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id));
  const [row] = orderId
    ? await q.where(and(eq(orders.id, orderId), eq(orders.userId, user.id)))
    : await q.where(eq(orders.userId, user.id)).orderBy(desc(orders.placedAt)).limit(1);
  if (!row) throw new AppError("not_found", orderId ? "Order not found" : "You have no orders yet", 404);
  return row;
}

export async function trackOrder(user: User, orderId?: string) {
  const { o, name } = await findOrder(user, orderId);
  return formatOrder(o, name);
}

export async function cancelOrder(user: User, orderId: string) {
  const { o, name } = await findOrder(user, orderId);
  const { status } = orderStatus(o);
  if (!CANCELLABLE.includes(status)) throw new AppError("cannot_cancel", `Order is ${status}; it can only be cancelled before PREPARING.`);
  const [u] = await db.update(orders).set({ cancelledAt: new Date() }).where(eq(orders.id, o.id)).returning();
  return formatOrder(u, name);
}

export async function recentOrders(user: User, limit = 5) {
  const rows = await db.select({ o: orders, name: restaurants.name }).from(orders)
    .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id))
    .where(eq(orders.userId, user.id)).orderBy(desc(orders.placedAt)).limit(limit);
  return rows.map(({ o, name }) => formatOrder(o, name));
}
