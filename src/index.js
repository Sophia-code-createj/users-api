import { createApp } from "./app.js";
import { serverConfig } from "./config/env.js";
import { isSupabaseConfigured } from "./config/supabase.js";

const { port, host, origins } = serverConfig();
const server = createApp({ origins }).listen(port, host, () => {
  console.log(`SideQuest API ready at http://${host}:${port}`);
  if (!isSupabaseConfigured())
    console.log("Supabase setup is required. See docs/assignment-6-setup.md.");
});
server.on("error", (error) => {
  console.error("Server could not start:", error.code);
  process.exitCode = 1;
});
const shutdown = () => server.close(() => process.exit(0));
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
