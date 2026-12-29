import "dotenv/config";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const required = [
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_TEST_EMAIL",
  "SUPABASE_TEST_PASSWORD",
];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(
    `Live Supabase verification is blocked. Configure ${missing.join(", ")} in the ignored backend .env. Use a dedicated confirmed test account.`,
  );
  process.exit(1);
}
const client = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_PUBLISHABLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const { data, error } = await client.auth.signInWithPassword({
  email: process.env.SUPABASE_TEST_EMAIL,
  password: process.env.SUPABASE_TEST_PASSWORD,
});
if (error) {
  console.error("Live sign-in did not complete:", error.message);
  process.exit(1);
}
try {
  const api = `http://${process.env.HOST || "127.0.0.1"}:${process.env.PORT || 3001}`;
  assert.equal((await fetch(`${api}/users/profiles`)).status, 401);
  const headers = { Authorization: `Bearer ${data.session.access_token}` };
  const response = await fetch(`${api}/users/profiles`, { headers });
  assert.equal(
    response.status,
    200,
    "Authenticated joined endpoint must return 200",
  );
  const users = await response.json();
  assert.ok(Array.isArray(users));
  assert.ok(
    users.every(
      (user) =>
        !Object.hasOwn(user, "email") &&
        !Object.hasOwn(user.user_profiles || {}, "date_of_birth"),
    ),
  );
  const privateRead = await client
    .from("user_profiles")
    .select("date_of_birth");
  assert.equal(
    privateRead.error?.code,
    "42501",
    "Direct birthday reads must be forbidden",
  );
  const admin = await fetch(`${api}/admin/stats`, { headers });
  assert.equal(
    admin.status,
    data.user.app_metadata?.role === "admin" ? 200 : 403,
  );
  console.log(
    JSON.stringify({
      liveSupabaseAuth: "passed",
      joinedProfiles: users.length,
      birthdayPrivacy: "passed",
      adminGuard: "passed",
    }),
  );
} finally {
  await client.auth.signOut({ scope: "local" });
}
