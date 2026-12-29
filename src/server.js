import "dotenv/config";
import { createApp } from "./app.js";
import { isSupabaseConfigured } from "./supabase.js";

const port = Number(process.env.PORT || 3001);
const host = process.env.HOST || "127.0.0.1";
const origins = (
  process.env.CLIENT_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173"
)
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);
const server = createApp({ origins }).listen(port, host, () => {
  console.log(`SideQuest API ready at http://${host}:${port}`);
  if (!isSupabaseConfigured())
    console.log(
      "Supabase setup is required. See GET /health and docs/assignment-6-setup.md.",
    );
});
server.on("error", (error) => {
  console.error("Server could not start:", error.code);
  process.exitCode = 1;
});
process.once("SIGINT", () => server.close(() => process.exit(0)));
process.once("SIGTERM", () => server.close(() => process.exit(0)));
