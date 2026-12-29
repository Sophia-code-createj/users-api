import "dotenv/config";

export function serverConfig(env = process.env) {
  const production = env.NODE_ENV === "production";
  const port = Number(env.PORT || 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("PORT must be an integer between 1 and 65535.");
  const origins = (
    env.CLIENT_ORIGINS ||
    (production ? "" : "http://localhost:5173,http://127.0.0.1:5173")
  )
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  for (const origin of origins) {
    let url;
    try {
      url = new URL(origin);
    } catch {
      throw new Error("CLIENT_ORIGINS must contain exact website origins.");
    }
    if (
      url.origin !== origin ||
      !["http:", "https:"].includes(url.protocol) ||
      (production && url.protocol !== "https:")
    )
      throw new Error(
        "CLIENT_ORIGINS must contain exact origins; production requires HTTPS.",
      );
  }
  if (production) {
    if (!origins.length)
      throw new Error("Set CLIENT_ORIGINS to your live Firebase origins.");
    if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY)
      throw new Error(
        "Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY before starting production.",
      );
    if (new URL(env.SUPABASE_URL).protocol !== "https:")
      throw new Error("Production SUPABASE_URL must use HTTPS.");
    if (env.SUPABASE_PUBLISHABLE_KEY.startsWith("sb_secret_"))
      throw new Error("Use a Supabase publishable key, not a secret key.");
  }
  return {
    port,
    host: production || env.RENDER ? "0.0.0.0" : env.HOST || "127.0.0.1",
    origins,
  };
}
