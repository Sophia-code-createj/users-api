import { createUserClient } from "../config/supabase.js";
import { HttpError } from "./errors.js";

export function requireAuth(clientFactory = createUserClient) {
  return async (req, res, next) => {
    const match = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || "");
    if (!match) throw new HttpError(401, "Sign in to continue.");
    const client = clientFactory(match[1]);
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
    req.auth = {
      client,
      user: data.user,
      isAdmin: data.user.app_metadata?.role === "admin",
    };
    next();
  };
}
export function requireAdmin(req, res, next) {
  if (!req.auth.isAdmin)
    throw new HttpError(403, "Administrator access is required.");
  next();
}
