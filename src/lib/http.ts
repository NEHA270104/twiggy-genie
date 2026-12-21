import { z } from "zod";
import { AppError } from "./errors";

/** Wraps a route handler: JSON in/out, AppError → status code, zod errors → 400. */
export function route(fn: (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<unknown>) {
  return async (req: Request, ctx: { params: Promise<Record<string, string>> }) => {
    try {
      return Response.json(await fn(req, ctx));
    } catch (e) {
      if (e instanceof AppError) return Response.json({ error: e.code, message: e.message }, { status: e.status });
      if (e instanceof z.ZodError) return Response.json({ error: "invalid_input", issues: e.issues }, { status: 400 });
      console.error(e);
      return Response.json({ error: "internal", message: "Something went wrong" }, { status: 500 });
    }
  };
}

export const body = async <T extends z.ZodTypeAny>(req: Request, schema: T): Promise<z.infer<T>> =>
  schema.parse(await req.json().catch(() => ({})));

export const diet = z.enum(["veg", "jain", "eggetarian", "nonveg"]);
export const profileSchema = z.object({
  name: z.string().max(80).optional(),
  address: z.string().max(300).optional(),
  city: z.string().min(2).max(40),
  lat: z.number().optional(), lng: z.number().optional(),
  diet: diet.default("veg"),
  allergens: z.array(z.string().max(40)).max(20).default([]),
  budget: z.number().int().positive().max(100000).default(500),
});
