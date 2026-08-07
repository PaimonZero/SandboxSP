import pg from "pg";
import { env } from "./env.js";

pg.types.setTypeParser(pg.types.builtins.INT8, (value) => Number(value));

export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: env.DB_POOL_MAX,
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error", error.message);
});
