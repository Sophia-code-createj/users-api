import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { HttpError } from "../middleware/errors.js";

export function isSupabaseConfigured() {
  return Boolean(
    process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY,
  );
}
// Forward the caller's session so database policies apply.
export function createUserClient(token) {
  if (!isSupabaseConfigured())
    throw new HttpError(
      503,
      "Supabase is not configured yet. Set the project URL and publishable key in the backend .env.",
    );
  return createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_PUBLISHABLE_KEY,
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );
}
