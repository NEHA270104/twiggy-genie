import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { route, body, profileSchema } from "@/lib/http";
import { hashPassword, signToken } from "@/lib/auth";
import { AppError } from "@/lib/errors";

const schema = profileSchema.extend({ email: z.string().email(), password: z.string().min(8).max(100) });

export const POST = route(async (req) => {
  const { email, password, ...profile } = await body(req, schema);
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, email.toLowerCase()));
  if (exists) throw new AppError("email_taken", "Email already registered", 409);
  const [u] = await db.insert(users).values({ ...profile, email: email.toLowerCase(), passwordHash: await hashPassword(password) }).returning({ id: users.id });
  return { token: await signToken(u.id) };
});
