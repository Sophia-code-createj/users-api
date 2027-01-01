import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { createClient } from "@supabase/supabase-js";
import { createApp } from "../src/app.js";

// HTTP fixtures emulate Auth/PostgREST only in tests. Production always calls Supabase.
test("Supabase SDK integration, authentication, joins, permissions and REST errors", async (t) => {
  const actor = "11111111-1111-4111-8111-111111111111";
  const profile = {
    id: 1,
    auth_user_id: actor,
    first_name: "Maya",
    last_name: "Chen",
    major: "Design",
    graduation_year: 2028,
    user_profiles: {
      id: 1,
      bio: "Walk with me.",
      interests: ["Outdoors"],
      contact_email: "contact@example.com",
    },
  };
  const seen = [];
  let joinedFailure = false;
  const provider = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const url = new URL(req.url, "http://test");
    const token = req.headers.authorization?.replace("Bearer ", "");
    const reply = (status, data) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    seen.push({
      method: req.method,
      path: url.pathname,
      select: url.searchParams.get("select"),
      token,
      body: body ? JSON.parse(body) : null,
    });
    if (url.pathname === "/auth/v1/user") {
      if (!["test-alice", "test-admin", "test-bob"].includes(token))
        return reply(401, { message: "Invalid token", code: "bad_jwt" });
      return reply(200, {
        id:
          token === "test-bob" ? "22222222-2222-4222-8222-222222222222" : actor,
        email: "login@example.com",
        app_metadata: { role: token === "test-admin" ? "admin" : "student" },
        user_metadata: { role: "admin" },
      });
    }
    if (url.pathname.endsWith("/rpc/get_my_profile"))
      return reply(200, {
        ...profile,
        email: "login@example.com",
        user_profiles: {
          ...profile.user_profiles,
          date_of_birth: "2000-01-02",
        },
      });
    if (url.pathname.endsWith("/rpc/save_my_profile")) {
      const input = JSON.parse(body);
      if (input.p_user_id === 2)
        return reply(403, { code: "42501", message: "Denied" });
      return reply(200, { ...profile, first_name: input.p_first_name });
    }
    if (url.pathname.endsWith("/rpc/delete_profile"))
      return reply(200, JSON.parse(body).p_user_id !== 999);
    if (url.pathname === "/rest/v1/users") {
      if (joinedFailure)
        return reply(503, { code: "PGRST000", message: "Unavailable" });
      if (req.method === "HEAD") {
        res.writeHead(200, { "Content-Range": "0-0/2" });
        return res.end();
      }
      return reply(
        200,
        url.searchParams.get("id") === "eq.999" ? [] : [profile],
      );
    }
    if (url.pathname === "/rest/v1/user_profiles") {
      res.writeHead(200, { "Content-Range": "0-0/2" });
      return res.end();
    }
    if (url.pathname === "/rest/v1/posts") {
      if (req.method === "HEAD") {
        res.writeHead(200, { "Content-Range": "0-0/1" });
        return res.end();
      }
      const post = {
        id: 3,
        author_id: 1,
        body: "A campus plan.",
        created_at: "2026-01-01T12:00:00Z",
        author: { first_name: "Maya", last_name: "Chen", auth_user_id: actor },
      };
      if (req.method === "DELETE") return reply(200, [{ id: 3 }]);
      if (req.method === "POST") return reply(201, post);
      return reply(200, [post]);
    }
    reply(404, { message: "Fixture route not found" });
  }).listen(0, "127.0.0.1");
  await once(provider, "listening");
  const providerUrl = `http://127.0.0.1:${provider.address().port}`;
  const factory = (token) =>
    createClient(providerUrl, "test-publishable-key", {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
  const server = createApp({ clientFactory: factory }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await new Promise((resolve) => provider.close(resolve));
  });
  const options = (token = "test-alice", method = "GET", body) => ({
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const input = {
    first_name: "New",
    last_name: "Student",
    bio: "Hello.",
    interests: ["Study"],
  };

  await t.test(
    "[SQ-SDK-001] blocks missing/invalid sessions and verifies the token with Auth",
    async () => {
      assert.equal((await fetch(`${base}/users/profiles`)).status, 401);
      assert.equal(
        (await fetch(`${base}/users/profiles`, options("invalid"))).status,
        401,
      );
      assert.ok(
        seen.some(
          (request) =>
            request.path === "/auth/v1/user" && request.token === "invalid",
        ),
      );
    },
  );
  await t.test(
    "[SQ-SDK-002] uses the SDK nested select and the caller token for the joined endpoint",
    async () => {
      const response = await fetch(`${base}/users/profiles`, options());
      assert.equal(response.status, 200);
      assert.equal(
        (await response.json())[0].user_profiles.bio,
        "Walk with me.",
      );
      const request = seen.findLast(
        (request) => request.path === "/rest/v1/users",
      );
      assert.match(request.select, /user_profiles\(/);
      assert.doesNotMatch(request.select, /date_of_birth|,email/);
      assert.equal(request.token, "test-alice");
    },
  );
  await t.test(
    "[SQ-SDK-003] keeps /me and /profiles ahead of the numeric ID route",
    async () => {
      assert.equal((await fetch(`${base}/users/me`, options())).status, 200);
      assert.equal((await fetch(`${base}/users/1`, options())).status, 200);
      assert.equal((await fetch(`${base}/users/999`, options())).status, 404);
      assert.equal(
        (await fetch(`${base}/users/not-id`, options())).status,
        400,
      );
    },
  );
  await t.test(
    "[SQ-SDK-004] creates/updates through atomic RPC and maps permission errors",
    async () => {
      assert.equal(
        (await fetch(`${base}/users`, options("test-alice", "POST", input)))
          .status,
        201,
      );
      assert.equal(
        (await fetch(`${base}/users/1`, options("test-alice", "PUT", input)))
          .status,
        200,
      );
      assert.equal(
        (await fetch(`${base}/users/2`, options("test-alice", "PUT", input)))
          .status,
        403,
      );
      const call = seen.findLast((request) =>
        request.path.endsWith("/rpc/save_my_profile"),
      );
      assert.equal(call.body.p_user_id, 2);
      assert.equal(call.body.p_bio, "Hello.");
      assert.equal(
        (await fetch(`${base}/users/1`, options("test-alice", "DELETE")))
          .status,
        204,
      );
      assert.equal(
        (await fetch(`${base}/users/999`, options("test-alice", "DELETE")))
          .status,
        404,
      );
    },
  );
  await t.test(
    "[SQ-SDK-005] validates dates, interests, bodies and posts before database calls",
    async () => {
      for (const extra of [
        { date_of_birth: "2000-02-31" },
        { interests: Array(9).fill("a") },
        { contact_email: "bad" },
        { first_name: "" },
        { graduation_year: 3000 },
      ]) {
        assert.equal(
          (
            await fetch(
              `${base}/users`,
              options("test-alice", "POST", { ...input, ...extra }),
            )
          ).status,
          400,
        );
      }
      assert.equal(
        (
          await fetch(
            `${base}/posts`,
            options("test-alice", "POST", { body: " " }),
          )
        ).status,
        400,
      );
    },
  );
  await t.test(
    "[SQ-SDK-006] joins post authors and restricts post deletion and admin endpoints",
    async () => {
      assert.equal((await fetch(`${base}/posts`, options())).status, 200);
      assert.equal(
        (
          await fetch(
            `${base}/posts`,
            options("test-alice", "POST", { body: "New plan" }),
          )
        ).status,
        201,
      );
      assert.equal(
        (await fetch(`${base}/posts/3`, options("test-bob", "DELETE"))).status,
        403,
      );
      assert.equal(
        (await fetch(`${base}/posts/3`, options("test-alice", "DELETE")))
          .status,
        204,
      );
      assert.equal((await fetch(`${base}/admin/stats`, options())).status, 403);
      const response = await fetch(
        `${base}/admin/stats`,
        options("test-admin"),
      );
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        users: 2,
        profiles: 2,
        posts: 1,
      });
    },
  );
  await t.test(
    "[SQ-SDK-007] returns useful upstream errors without leaking provider details",
    async () => {
      joinedFailure = true;
      const response = await fetch(`${base}/users/profiles`, options());
      assert.equal(response.status, 503);
      assert.equal(
        (await response.json()).error,
        "The directory service is unavailable. Please try again.",
      );
    },
  );
});
