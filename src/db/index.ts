import { neon, Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle as drizzleHttp, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { drizzle as drizzleWs } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

// Default: Neon over HTTP — stateless, one fetch per query, ideal for serverless (Netlify Functions):
// no WebSocket that can go stale between requests.
// DB_DRIVER=ws uses a WebSocket pool instead (handy for long-running scripts).
const useWs = process.env.DB_DRIVER === "ws";
let pool: Pool | undefined;
if (useWs) {
  neonConfig.webSocketConstructor = ws;
  pool = new Pool({ connectionString: url });
}

// Both drivers expose the same query API; typed as one so call sites stay simple.
export const db: NeonHttpDatabase<typeof schema> = useWs
  ? (drizzleWs(pool!, { schema }) as unknown as NeonHttpDatabase<typeof schema>)
  : drizzleHttp(neon(url), { schema });
export const closeDb = async () => { await pool?.end(); };
export * from "./schema";
