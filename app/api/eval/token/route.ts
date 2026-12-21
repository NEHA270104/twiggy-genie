import { z } from "zod";
import { db, users } from "@/db";
import { route, body, diet } from "@/lib/http";
import { signToken } from "@/lib/auth";

// Contract from the brief: creates a fresh user with this profile and returns an MCP bearer token.
const schema = z.object({
  diet, allergens: z.array(z.string()).default([]),
  city: z.string().min(2), budget: z.number().int().positive().default(500),
});

export const POST = route(async (req) => {
  const p = await body(req, schema);
  const [u] = await db.insert(users).values({ ...p, isEval: true, name: "Eval user" }).returning({ id: users.id });
  return { token: await signToken(u.id, 1) };
});
