import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { route, body } from "@/lib/http";
import { checkPassword, signToken } from "@/lib/auth";
import { AppError } from "@/lib/errors";

export const POST = route(async (req) => {
  const { email, password } = await body(req, z.object({ email: z.string().email(), password: z.string() }));
  const [u] = await db.select().from(users).where(eq(users.email, email.toLowerCase()));
  if (!u?.passwordHash || !(await checkPassword(password, u.passwordHash))) throw new AppError("bad_credentials", "Wrong email or password", 401);
  return { token: await signToken(u.id) };
});
