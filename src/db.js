import "dotenv/config";
import pg from "pg";

for (const key of ["PGHOST", "PGPORT", "PGDATABASE", "PGUSER", "PGPASSWORD"]) {
  if (!process.env[key])
    throw new Error(`Missing ${key}. Run npm run setup:env first.`);
}

export const databaseConfig = {
  host: process.env.PGHOST,
  port: Number(process.env.PGPORT),
  database: process.env.PGDATABASE,
  user: process.env.PGUSER,
  password: process.env.PGPASSWORD,
  connectionTimeoutMillis: 5000,
  query_timeout: 10000,
  statement_timeout: 10000,
  max: 10,
};

export const pool = new pg.Pool(databaseConfig);
pool.on("error", (error) =>
  console.error("Idle database connection failed:", error.code || "UNKNOWN"),
);
