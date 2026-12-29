import { randomBytes } from "node:crypto";
import { writeFile, access } from "node:fs/promises";

const envPath = new URL("../.env", import.meta.url);
try {
  await access(envPath);
  console.log(".env already exists; existing credentials were preserved.");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  const contents = [
    "HOST=127.0.0.1",
    "PORT=3001",
    "PGHOST=127.0.0.1",
    "PGPORT=5432",
    "PGDATABASE=sidequest",
    "PGUSER=sidequest_app",
    `PGPASSWORD=${randomBytes(32).toString("hex")}`,
    "CLIENT_ORIGINS=http://localhost:5173,http://127.0.0.1:5173",
    "SUPABASE_URL=",
    "SUPABASE_PUBLISHABLE_KEY=",
    "",
  ].join("\n");
  await writeFile(envPath, contents, { mode: 0o600, flag: "wx" });
  console.log(
    "Created ignored .env with a generated local password. No credentials were printed.",
  );
}
