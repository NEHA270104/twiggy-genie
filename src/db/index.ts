import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

// WebSocket connection (same as drizzle-kit push). Works locally and on Netlify.
neonConfig.webSocketConstructor = ws;

export const pool = new Pool({ connectionString: url });
export const db = drizzle(pool, { schema });
export * from "./schema";