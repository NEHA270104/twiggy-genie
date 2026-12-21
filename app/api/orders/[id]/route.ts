import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { trackOrder } from "@/lib/commerce";

export const GET = route(async (req, ctx) => trackOrder(await requireUser(req), (await ctx.params).id));
