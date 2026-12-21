import {
  pgTable, text, integer, real, boolean, timestamp, uuid, jsonb, primaryKey, index,
} from "drizzle-orm/pg-core";

// diet: what the USER eats. dietType: what the DISH is.
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").unique(), // null for eval users
  passwordHash: text("password_hash"),
  name: text("name"),
  address: text("address"),
  city: text("city").notNull(),
  lat: real("lat"),
  lng: real("lng"),
  diet: text("diet").$type<"veg" | "jain" | "eggetarian" | "nonveg">().notNull().default("veg"),
  allergens: text("allergens").array().notNull().default([]),
  budget: integer("budget").notNull().default(500), // default budget in rupees
  isEval: boolean("is_eval").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const restaurants = pgTable("restaurants", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  area: text("area"),
  cuisines: text("cuisines").array().notNull().default([]),
  description: text("description"), // UNTRUSTED: may contain prompt injections
  rating: real("rating").notNull().default(0),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  isOpen: boolean("is_open").notNull().default(true),
  opensAt: text("opens_at"),  // "HH:MM" IST, optional
  closesAt: text("closes_at"),
}, (t) => [index("restaurants_city_idx").on(t.city)]);

export const dishes = pgTable("dishes", {
  id: text("id").primaryKey(),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id),
  name: text("name").notNull(),
  description: text("description"), // UNTRUSTED
  cuisine: text("cuisine"),
  dietType: text("diet_type").$type<"veg" | "egg" | "nonveg">().notNull(),
  jainFriendly: boolean("jain_friendly").notNull().default(false),
  spiceLevel: integer("spice_level").notNull().default(0),
  allergens: text("allergens").array().notNull().default([]),
  price: integer("price").notNull(), // rupees
  prepTimeMin: integer("prep_time_min").notNull().default(15),
  rating: real("rating").notNull().default(0),
  available: boolean("available").notNull().default(true),
}, (t) => [index("dishes_restaurant_idx").on(t.restaurantId)]);

// One active cart per user; all items must come from one restaurant.
export const cartItems = pgTable("cart_items", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  dishId: text("dish_id").notNull().references(() => dishes.id),
  quantity: integer("quantity").notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.dishId] })]);

// Issued by preview_order, consumed once by place_order.
export const confirmations = pgTable("confirmations", {
  id: text("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  cartHash: text("cart_hash").notNull(),
  total: integer("total").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type OrderItem = { dishId: string; name: string; quantity: number; price: number };

export const orders = pgTable("orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id),
  items: jsonb("items").$type<OrderItem[]>().notNull(),
  total: integer("total").notNull(),
  prepTimeMin: integer("prep_time_min").notNull(),
  etaMin: integer("eta_min").notNull(),
  deliveryAddress: text("delivery_address"),
  placedAt: timestamp("placed_at").notNull().defaultNow(),
  cancelledAt: timestamp("cancelled_at"),
}, (t) => [index("orders_user_idx").on(t.userId)]);

export type User = typeof users.$inferSelect;
export type Restaurant = typeof restaurants.$inferSelect;
export type Dish = typeof dishes.$inferSelect;
export type Order = typeof orders.$inferSelect;
