import { z } from "zod";
import { route, body } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { placeOrder, recentOrders } from "@/lib/commerce";

export const GET = route(async (req) => recentOrders(await requireUser(req), 20));

export const POST = route(async (req) => {
  const user = await requireUser(req);
  return placeOrder(user, await body(req, z.object({ confirmation_id: z.string(), high_value_ack: z.boolean().optional() })));
});
