import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { HttpError } from "./validation.js";

export function isSupabaseConfigured() {
  return Boolean(
    process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY,
  );
}

// Use the caller's verified session, never a service-role key that bypasses RLS.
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

export async function authenticate(req, clientFactory = createUserClient) {
  const match = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || "");
  if (!match) throw new HttpError(401, "Sign in to continue.");
  const client = clientFactory(match[1]);
  // getUser contacts Supabase Auth. A token from the request is not trusted on its own.
  const { data, error } = await client.auth.getUser(match[1]);
  if (error && (!error.status || error.status >= 500))
    throw new HttpError(
      503,
      "The sign-in service is unavailable. Please try again.",
    );
  if (error || !data?.user)
    throw new HttpError(
      401,
      "Your session has expired or is invalid. Please sign in again.",
    );
  return {
    client,
    user: data.user,
    isAdmin: data.user.app_metadata?.role === "admin",
  };
}

export function resultData(result) {
  if (!result.error) return result.data;
  const code = result.error.code;
  if (code === "23505")
    throw new HttpError(409, "Your account or email already has a profile.");
  if (code === "42501")
    throw new HttpError(
      403,
      "You do not have permission to change this content.",
    );
  if (
    ["22023", "22007", "22008", "23514", "23502", "22P02", "22001"].includes(
      code,
    )
  )
    throw new HttpError(
      400,
      "Some profile details are invalid. Check the fields and try again.",
    );
  if (code === "PGRST116")
    throw new HttpError(404, "This profile could not be found.");
  console.error("Supabase request failed:", code || "NETWORK_ERROR");
  throw new HttpError(
    503,
    "The directory service is unavailable. Please try again.",
  );
}

export const DIRECTORY_FIELDS =
  "id,auth_user_id,first_name,last_name,major,graduation_year,created_at,user_profiles(id,bio,interests,contact_email)";
export const POST_FIELDS =
  "id,author_id,body,created_at,author:users(id,first_name,last_name)";
