import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

// Uma única conexão por processo, reaproveitada entre recargas do `next dev`.
// Em produção (Vercel), a DATABASE_URL é o endereço COM pooler do Neon: cada
// instância da função abre poucas conexões e o pooler do Neon divide o banco
// entre elas. Conexões paradas fecham logo, para não ficarem penduradas quando
// a instância é congelada.
const global = globalThis as unknown as { pool?: Pool };
const pool = global.pool ?? new Pool({
  connectionString: process.env.DATABASE_URL,
  max: process.env.NODE_ENV === "production" ? 5 : 10,
  idleTimeoutMillis: 10_000,
});
if (process.env.NODE_ENV !== "production") global.pool = pool;

export const db = drizzle(pool, { schema, casing: "snake_case" });
export type Db = typeof db;
