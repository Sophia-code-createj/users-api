import { pool } from "./db.js";
import { createApp } from "./app.js";

const port = Number(process.env.PORT || 3001);
const host = process.env.HOST || "127.0.0.1";
const origins = (process.env.CLIENT_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
await pool.query("SELECT 1 FROM users LIMIT 1");
const server = createApp(pool, origins).listen(port, host, () =>
  console.log(`SideQuest API ready at http://${host}:${port}`),
);
server.on("error", async (error) => {
  console.error("Server could not start:", error.code);
  await pool.end();
  process.exitCode = 1;
});
async function shutdown() {
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
