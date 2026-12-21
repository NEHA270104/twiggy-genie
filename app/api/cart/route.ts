import { z } from "zod";
import { route, body } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { addToCart, viewCart, clearCart } from "@/lib/commerce";

export const GET = route(async (req) => viewCart(await requireUser(req)));

export const POST = route(async (req) => {
  const user = await requireUser(req);
  const input = await body(req, z.object({
    dish_id: z.string(), quantity: z.number().int().min(0).max(20).default(1),
    mode: z.enum(["add", "set"]).optional(), replace_cart: z.boolean().optional(),
  }));
  return addToCart(user, input);
});

export const DELETE = route(async (req) => clearCart(await requireUser(req)));
