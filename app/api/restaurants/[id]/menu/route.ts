import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { getMenu } from "@/lib/commerce";

export const GET = route(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  return getMenu(user, id, { only_allowed: new URL(req.url).searchParams.get("all") !== "true" });
});
