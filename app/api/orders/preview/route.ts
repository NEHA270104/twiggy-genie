import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { previewOrder } from "@/lib/commerce";

export const POST = route(async (req) => previewOrder(await requireUser(req)));
