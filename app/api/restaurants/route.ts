import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { searchRestaurants } from "@/lib/commerce";

const num = (v: string | null) => (v == null || v === "" ? undefined : Number(v));

export const GET = route(async (req) => {
  const user = await requireUser(req);
  const q = new URL(req.url).searchParams;
  return searchRestaurants(user, {
    query: q.get("q") ?? undefined, cuisine: q.get("cuisine") ?? undefined, city: q.get("city") ?? undefined,
    veg_only: q.get("veg") === "true", max_price: num(q.get("max_price")), min_rating: num(q.get("min_rating")),
    max_eta_min: num(q.get("max_eta")), min_spice: num(q.get("min_spice")), max_spice: num(q.get("max_spice")),
  });
});
