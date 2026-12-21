import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { route, body, profileSchema } from "@/lib/http";
import { requireUser } from "@/lib/auth";

const view = ({ passwordHash, ...u }: typeof users.$inferSelect) => u;

export const GET = route(async (req) => view(await requireUser(req)));

export const PUT = route(async (req) => {
  const u = await requireUser(req);
  const patch = await body(req, profileSchema.partial());
  const [updated] = await db.update(users).set(patch).where(eq(users.id, u.id)).returning();
  return view(updated);
});
