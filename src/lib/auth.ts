import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, users, type User } from "@/db";
import { AppError } from "./errors";

const secret = () => {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 32) throw new Error("JWT_SECRET must be set (32+ chars)");
  return new TextEncoder().encode(s);
};

export const hashPassword = (p: string) => bcrypt.hash(p, 10);
export const checkPassword = (p: string, h: string) => bcrypt.compare(p, h);

export async function signToken(userId: string, days = 7): Promise<string> {
  return new SignJWT({}).setProtectedHeader({ alg: "HS256" })
    .setSubject(userId).setIssuedAt().setExpirationTime(`${days}d`).setIssuer("twiggy")
    .sign(secret());
}

/** Returns the user id, or null if the token is missing/invalid/expired. */
export async function verifyToken(token: string | null | undefined): Promise<string | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { issuer: "twiggy", algorithms: ["HS256"] });
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

export function bearer(req: Request): string | null {
  const h = req.headers.get("authorization") || "";
  return h.toLowerCase().startsWith("bearer ") ? h.slice(7).trim() : null;
}

/** Loads the user for a request or throws 401. Every cart/order query is scoped by this id. */
export async function requireUser(req: Request): Promise<User> {
  const id = await verifyToken(bearer(req));
  if (!id) throw new AppError("unauthorized", "Missing or invalid bearer token", 401);
  return loadUser(id);
}

export async function loadUser(id: string): Promise<User> {
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u) throw new AppError("unauthorized", "User not found", 401);
  return u;
}
