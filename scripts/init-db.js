import { readFile } from "node:fs/promises";
import { pool } from "../src/config/postgres.js";

try {
  await pool.query(
    await readFile(new URL("../sql/schema.sql", import.meta.url), "utf8"),
  );
  console.log("PostgreSQL users table is ready.");
} finally {
  await pool.end();
}
