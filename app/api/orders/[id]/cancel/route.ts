import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { cancelOrder } from "@/lib/commerce";

export const POST = route(async (req, ctx) => cancelOrder(await requireUser(req), (await ctx.params).id));
