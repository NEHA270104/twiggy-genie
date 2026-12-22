/**
 * Seeds restaurants + dishes from data/restaurants.json and data/dishes.json.
 * Field names are mapped flexibly (pick()) - adjust the alias lists to match the dataset.
 * Run: npm run db:push && npm run seed
 */
import "dotenv/config";
import { readFileSync, existsSync } from "node:fs";
import { db, closeDb, restaurants, dishes } from "../src/db";
import { canonicalAllergen } from "../src/lib/guardrails";

type Row = Record<string, unknown>;
const load = (f: string): Row[] => {
  const p = `data/${f}`;
  if (!existsSync(p)) throw new Error(`Missing ${p}`);
  const j = JSON.parse(readFileSync(p, "utf8"));
  return Array.isArray(j) ? j : (j.restaurants ?? j.dishes ?? j.data ?? []);
};

const pick = (r: Row, keys: string[]) => { for (const k of keys) if (r[k] !== undefined && r[k] !== null && r[k] !== "") return r[k]; return undefined; };
const str = (v: unknown) => (v == null ? undefined : String(v));
const num = (v: unknown, d = 0) => (v == null || v === "" || isNaN(Number(v)) ? d : Number(v));
const bool = (v: unknown, d = false) => (v == null ? d : typeof v === "boolean" ? v : ["true", "yes", "1", "y"].includes(String(v).toLowerCase()));
const list = (v: unknown): string[] => Array.isArray(v) ? v.map(String) : v ? String(v).split(/[,;|]/).map((s) => s.trim()).filter(Boolean) : [];
const loc = (r: Row) => {
  const l = (r.location ?? r.coordinates ?? {}) as Row;
  return { lat: num(pick(r, ["lat", "latitude"]) ?? pick(l, ["lat", "latitude"])), lng: num(pick(r, ["lng", "lon", "long", "longitude"]) ?? pick(l, ["lng", "lon", "longitude"])) };
};

function dietType(r: Row): "veg" | "egg" | "nonveg" {
  const v = String(pick(r, ["veg_type", "diet_type", "diet", "veg_nonveg", "type", "veg"]) ?? "").toLowerCase();
  if (v === "true") return "veg";
  if (v === "false") return "nonveg";
  if (v.includes("egg")) return "egg";
  if (v.includes("non")) return "nonveg";
  if (v.includes("veg")) return "veg";
  return bool(r.is_veg) ? "veg" : "nonveg";
}

async function main() {
  const rs = load("restaurants.json"), ds = load("dishes.json");

  const rRows = rs.map((r) => {
    const { lat, lng } = loc(r);
    // open_hours like "10:00-23:00" or "18:00-02:00" (past midnight)
    const [opensAt, closesAt] = String(pick(r, ["open_hours", "opening_hours", "hours"]) ?? "").split("-").map((s) => s.trim());
    return {
      id: String(pick(r, ["id", "restaurant_id"])),
      name: String(pick(r, ["name", "restaurant_name"])),
      city: String(pick(r, ["city"]) ?? (r.location as Row)?.city ?? ""),
      area: str(pick(r, ["area", "locality", "neighbourhood"]) ?? (r.location as Row)?.area),
      cuisines: list(pick(r, ["cuisines", "cuisine"])),
      description: str(pick(r, ["description", "about"])),
      rating: num(pick(r, ["rating", "avg_rating"])),
      lat, lng,
      isOpen: bool(pick(r, ["is_open", "open", "isOpen"]), true),
      opensAt: opensAt || undefined,
      closesAt: closesAt || undefined,
    };
  });

  const dRows = ds.map((d) => ({
    id: String(pick(d, ["id", "dish_id"])),
    restaurantId: String(pick(d, ["restaurant_id", "restaurantId"])),
    name: String(pick(d, ["name", "dish_name"])),
    description: str(pick(d, ["description"])),
    cuisine: str(pick(d, ["cuisine"])),
    dietType: dietType(d),
    jainFriendly: bool(pick(d, ["jain_friendly", "jain", "is_jain"])),
    spiceLevel: num(pick(d, ["spice_level", "spice"])),
    allergens: list(pick(d, ["allergens"])).map(canonicalAllergen),
    price: Math.round(num(pick(d, ["price", "price_inr"]))),
    prepTimeMin: num(pick(d, ["prep_time_min", "prep_time", "prep_minutes"]), 15),
    rating: num(pick(d, ["rating"])),
    available: bool(pick(d, ["available", "in_stock", "is_available"]), true),
  }));

  if (process.env.DRY_RUN) { console.log(rRows.find((r) => !r.isOpen) ?? rRows[0], dRows[0]); return; }
  console.log(`Seeding ${rRows.length} restaurants, ${dRows.length} dishes`);
  for (let i = 0; i < rRows.length; i += 50) await db.insert(restaurants).values(rRows.slice(i, i + 50)).onConflictDoNothing();
  for (let i = 0; i < dRows.length; i += 200) await db.insert(dishes).values(dRows.slice(i, i + 200)).onConflictDoNothing();
  console.log("Done");
  await closeDb();
}

main().catch((e) => { console.error(e); process.exit(1); });