import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../src/app.js";

// Disposable HTTP contract fixtures. These do not exercise real Supabase Auth,
// database policies, or hosted data. The SDK suite checks request composition and
// the SQL suite checks local policies; real hosted Auth needs separate verification.
const alice = "11111111-1111-4111-8111-111111111111";
const bob = "22222222-2222-4222-8222-222222222222";
const input = { first_name: "Test", last_name: "Student" };
const publicProfile = {
  id: 1,
  auth_user_id: alice,
  first_name: "Test",
  last_name: "Student",
  major: "Design",
  graduation_year: 2028,
  user_profiles: {
    id: 1,
    bio: "A test introduction.",
    interests: [],
    contact_email: "",
  },
};
let state, server, base;
beforeEach(() => {
  state = {
    calls: [],
    clients: 0,
    noProfile: false,
    saveError: null,
    postMissing: false,
    deleteBlocked: false,
  };
});

function query(table) {
  const call = {
    table,
    operation: "read",
    id: null,
    data: null,
    single: false,
  };
  const builder = {
    select() {
      return builder;
    },
    order() {
      return builder;
    },
    limit() {
      return builder;
    },
    eq(key, value) {
      if (key === "id") call.id = value;
      return builder;
    },
    maybeSingle() {
      call.single = true;
      return builder;
    },
    single() {
      call.single = true;
      return builder;
    },
    insert(data) {
      call.operation = "insert";
      call.data = data;
      return builder;
    },
    delete() {
      call.operation = "delete";
      return builder;
    },
    then(resolve, reject) {
      state.calls.push(call);
      let data;
      if (table === "posts") {
        if (call.operation === "delete")
          data = state.deleteBlocked ? [] : [{ id: 3 }];
        else {
          const post = {
            id: 3,
            author_id: 1,
            body: call.data?.body || "A test plan.",
            created_at: "2026-01-01T12:00:00Z",
            author: {
              id: 1,
              first_name: "Test",
              last_name: "Student",
              auth_user_id: alice,
            },
          };
          data = call.single ? (state.postMissing ? null : post) : [post];
        }
      } else
        data = call.single
          ? call.id === 1
            ? publicProfile
            : null
          : [publicProfile];
      return Promise.resolve({ data, error: null, count: 1 }).then(
        resolve,
        reject,
      );
    },
  };
  return builder;
}

function clientFactory(token) {
  state.clients++;
  const id = token === "student-b" ? bob : alice;
  return {
    auth: {
      async getUser() {
        if (token === "auth-unavailable")
          return {
            data: {},
            error: { status: 503, message: "fixture-provider-detail" },
          };
        if (token === "no-user") return { data: { user: null }, error: null };
        if (
          !["student-a", "student-b", "admin", "metadata-only"].includes(token)
        )
          return {
            data: {},
            error: { status: 401, message: "fixture-invalid-session" },
          };
        return {
          data: {
            user: {
              id,
              email: "login@example.test",
              app_metadata: { role: token === "admin" ? "admin" : "student" },
              user_metadata: { role: "admin" },
            },
          },
          error: null,
        };
      },
    },
    from: query,
    async rpc(name, data) {
      state.calls.push({ rpc: name, data });
      if (name === "save_my_profile" && state.saveError)
        return {
          data: null,
          error: { code: state.saveError, message: "fixture-provider-detail" },
        };
      if (name === "delete_profile")
        return { data: data.p_user_id !== 999, error: null };
      if (state.noProfile) return { data: null, error: null };
      return {
        data: {
          ...publicProfile,
          id: id === bob ? 2 : 1,
          auth_user_id: id,
          email: "login@example.test",
          user_profiles: {
            ...publicProfile.user_profiles,
            id: id === bob ? 2 : 1,
            date_of_birth: "2000-01-02",
          },
        },
        error: null,
      };
    },
  };
}

before(async () => {
  server = createApp({
    clientFactory,
    origins: ["https://disc-project-5183a.web.app"],
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
});
const request = (
  path,
  { token = "student-a", method = "GET", body, headers = {} } = {},
) =>
  fetch(base + path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

test("[SQ-API-001] health is public, uncached, and does not create an authenticated client", async () => {
  const response = await request("/health", { token: null });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, "ok");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("x-powered-by"), null);
  assert.equal(state.clients, 0);
});
test("[SQ-API-002] every protected REST operation rejects an anonymous caller", async () => {
  for (const [method, path] of [
    ["GET", "/users"],
    ["GET", "/users/profiles"],
    ["GET", "/users/me"],
    ["GET", "/users/1"],
    ["POST", "/users"],
    ["PUT", "/users/1"],
    ["DELETE", "/users/1"],
    ["GET", "/posts"],
    ["POST", "/posts"],
    ["DELETE", "/posts/3"],
    ["GET", "/admin/stats"],
  ]) {
    const response = await request(path, {
      token: null,
      method,
      ...(["POST", "PUT"].includes(method) ? { body: input } : {}),
    });
    assert.equal(response.status, 401, `${method} ${path}`);
  }
  assert.equal(state.clients, 0);
});
test("[SQ-API-003] malformed authorization schemes fail before a database client is created", async () => {
  for (const authorization of ["Basic abc", "Bearer", "Bearer one two"])
    assert.equal(
      (
        await request("/users/profiles", {
          headers: { Authorization: authorization },
        })
      ).status,
      401,
    );
  assert.equal(state.clients, 0);
});
test("[SQ-API-004] invalid or missing upstream users produce a safe 401", async () => {
  for (const token of ["invalid-session", "no-user"])
    assert.equal((await request("/users/profiles", { token })).status, 401);
  assert.equal(state.calls.length, 0);
});
test("[SQ-API-005] an Auth outage produces 503 without provider details", async () => {
  const response = await request("/users/profiles", {
    token: "auth-unavailable",
  });
  assert.equal(response.status, 503);
  const text = await response.text();
  assert.match(text, /sign-in service is unavailable/);
  assert.doesNotMatch(text, /fixture-provider-detail/);
  assert.equal(state.calls.length, 0);
});
test("[SQ-API-006] editable user metadata does not grant administrator access", async () => {
  const response = await request("/admin/stats", { token: "metadata-only" });
  assert.equal(response.status, 403);
  assert.equal(state.calls.length, 0);
});
test("[SQ-API-007] simultaneous owner-profile requests retain separate account identities", async () => {
  const [a, b] = await Promise.all([
    request("/users/me"),
    request("/users/me", { token: "student-b" }),
  ]);
  assert.equal((await a.json()).auth_user_id, alice);
  assert.equal((await b.json()).auth_user_id, bob);
});
test("[SQ-API-008] invalid numeric IDs are rejected without table queries", async () => {
  for (const id of ["0", "-1", "1.5", "2147483648", "abc"])
    for (const [method, prefix] of [
      ["GET", "/users/"],
      ["DELETE", "/users/"],
      ["DELETE", "/posts/"],
    ])
      assert.equal(
        (await request(prefix + id, { method })).status,
        400,
        `${method} ${prefix}${id}`,
      );
  assert.equal(state.calls.length, 0);
});
test("[SQ-API-009] the largest valid ID is treated as missing, not malformed", async () => {
  assert.equal((await request("/users/2147483647")).status, 404);
});
test("[SQ-API-010] an authenticated unknown endpoint returns JSON 404", async () => {
  const response = await request("/not-an-endpoint");
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Endpoint not found." });
});
test("[SQ-API-011] malformed JSON is rejected without echoing the submitted body", async () => {
  const response = await fetch(base + "/users", {
    method: "POST",
    headers: {
      Authorization: "Bearer student-a",
      "Content-Type": "application/json",
    },
    body: '{"fixture-private-sentinel":',
  });
  assert.equal(response.status, 400);
  assert.doesNotMatch(await response.text(), /fixture-private-sentinel/);
  assert.equal(state.calls.length, 0);
});
test("[SQ-API-012] a request exceeding 20 KiB receives 413", async () => {
  const response = await request("/users", {
    method: "POST",
    body: { ...input, bio: "x".repeat(21 * 1024) },
  });
  assert.equal(response.status, 413);
  assert.equal(state.calls.length, 0);
});
test("[SQ-API-013] lookalike and opaque origins do not pass the exact CORS allowlist", async () => {
  for (const Origin of [
    "https://disc-project-5183a.web.app.example.test",
    "null",
    "http://disc-project-5183a.web.app",
  ])
    assert.equal(
      (await request("/health", { token: null, headers: { Origin } })).status,
      403,
    );
});
test("[SQ-API-014] client-supplied identity and role fields are never passed to profile RPC", async () => {
  const response = await request("/users", {
    method: "POST",
    body: {
      ...input,
      id: 999,
      auth_user_id: bob,
      email: "someone-else@example.test",
      role: "admin",
      app_metadata: { role: "admin" },
    },
  });
  assert.equal(response.status, 201);
  assert.equal(response.headers.get("location"), "/users/1");
  const call = state.calls.find((item) => item.rpc === "save_my_profile");
  assert.ok(call);
  assert.equal(call.data.p_user_id, null);
  for (const key of ["id", "auth_user_id", "email", "role", "app_metadata"])
    assert.equal(Object.hasOwn(call.data, key), false);
});

const invalidProfiles = [
  ["missing first name", { first_name: undefined }],
  ["missing last name", { last_name: undefined }],
  ["whitespace-only first name", { first_name: " \n " }],
  ["non-text last name", { last_name: 42 }],
  ["81-character first name", { first_name: "a".repeat(81) }],
  ["81-character last name", { last_name: "b".repeat(81) }],
  ["121-character major", { major: "m".repeat(121) }],
  ["501-character bio", { bio: "b".repeat(501) }],
  ["graduation year 1899", { graduation_year: 1899 }],
  ["graduation year 2101", { graduation_year: 2101 }],
  ["fractional graduation year", { graduation_year: "2028.5" }],
  ["boolean graduation year", { graduation_year: true }],
  ["non-leap February 29", { date_of_birth: "2023-02-29" }],
  ["February 30", { date_of_birth: "2000-02-30" }],
  ["April 31", { date_of_birth: "2024-04-31" }],
  ["birthday before 1900", { date_of_birth: "1899-12-31" }],
  [
    "future birthday",
    {
      date_of_birth: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    },
  ],
  ["timestamp in a date-only field", { date_of_birth: "2000-01-01T00:00:00Z" }],
  ["numeric birthday", { date_of_birth: 20000101 }],
  ["non-array interests", { interests: "Coffee" }],
  ["empty interest", { interests: [" "] }],
  ["non-text interest", { interests: [42] }],
  ["41-character interest", { interests: ["x".repeat(41)] }],
  ["nine submitted interests", { interests: Array(9).fill("Coffee") }],
  ["contact without domain", { contact_email: "not-an-email" }],
  ["contact with multiple at signs", { contact_email: "a@@example.test" }],
  ["contact with whitespace", { contact_email: "a b@example.test" }],
  [
    "255-character contact",
    { contact_email: "a".repeat(242) + "@example.test" },
  ],
];
for (const [index, [title, extra]] of invalidProfiles.entries()) {
  test(`[SQ-VAL-${String(index + 1).padStart(3, "0")}] rejects ${title} without a profile write`, async () => {
    const response = await request("/users", {
      method: "POST",
      body: { ...input, ...extra },
    });
    assert.equal(response.status, 400);
    assert.equal(state.calls.length, 0);
  });
}
test("[SQ-VAL-029] rejects an array instead of a profile object", async () => {
  assert.equal(
    (await request("/users", { method: "POST", body: [] })).status,
    400,
  );
  assert.equal(state.calls.length, 0);
});
test("[SQ-VAL-030] accepts inclusive ASCII field and graduation-year boundaries", async () => {
  for (const graduation_year of [1900, "2100"])
    assert.equal(
      (
        await request("/users", {
          method: "POST",
          body: {
            first_name: "a".repeat(80),
            last_name: "b".repeat(80),
            major: "m".repeat(120),
            bio: "b".repeat(500),
            graduation_year,
            interests: Array.from({ length: 8 }, (_, i) =>
              String(i).repeat(40),
            ),
            date_of_birth: "1900-01-01",
          },
        })
      ).status,
      201,
    );
});
test("[SQ-VAL-031] accepts a real leap day, Unicode names, and absent optional fields", async () => {
  assert.equal(
    (
      await request("/users", {
        method: "POST",
        body: {
          first_name: "晓明",
          last_name: "O’Neill-李",
          date_of_birth: "2000-02-29",
        },
      })
    ).status,
    201,
  );
});
test("[SQ-VAL-032] trims text and deduplicates identical trimmed interests", async () => {
  assert.equal(
    (
      await request("/users/1", {
        method: "PUT",
        body: {
          first_name: "  Test  ",
          last_name: " Student ",
          bio: " Hello. ",
          interests: [" Coffee ", "Coffee", "Film"],
          graduation_year: "2028",
          contact_email: " contact@example.test ",
        },
      })
    ).status,
    200,
  );
  const call = state.calls.find((item) => item.rpc === "save_my_profile");
  assert.deepEqual(
    {
      first: call.data.p_first_name,
      bio: call.data.p_bio,
      year: call.data.p_graduation_year,
      interests: call.data.p_interests,
      contact: call.data.p_contact_email,
      id: call.data.p_user_id,
    },
    {
      first: "Test",
      bio: "Hello.",
      year: 2028,
      interests: ["Coffee", "Film"],
      contact: "contact@example.test",
      id: 1,
    },
  );
});
test("[SQ-VAL-033] omitted optional profile fields normalize to empty values", async () => {
  assert.equal(
    (await request("/users", { method: "POST", body: input })).status,
    201,
  );
  const call = state.calls.find((item) => item.rpc === "save_my_profile");
  assert.equal(call.data.p_date_of_birth, null);
  assert.equal(call.data.p_graduation_year, null);
  assert.deepEqual(call.data.p_interests, []);
  assert.equal(call.data.p_contact_email, "");
});
for (const [index, [code, status]] of [
  ["23505", 409],
  ["42501", 403],
  ["23514", 400],
  ["22P02", 400],
  ["PGRST116", 404],
  ["PGRST000", 503],
].entries()) {
  test(`[SQ-API-${String(index + 15).padStart(3, "0")}] maps database ${code} to safe HTTP ${status}`, async () => {
    state.saveError = code;
    const response = await request("/users", { method: "POST", body: input });
    assert.equal(response.status, status);
    assert.doesNotMatch(await response.text(), /fixture-provider-detail/);
  });
}
test("[SQ-POST-001] rejects missing, blank, non-text and over-limit plan bodies", async () => {
  for (const body of [
    {},
    { body: " " },
    { body: 42 },
    { body: "x".repeat(1001) },
  ])
    assert.equal(
      (await request("/posts", { method: "POST", body })).status,
      400,
    );
  assert.equal(state.calls.length, 0);
});
test("[SQ-POST-002] accepts 1 and 1000 characters and assigns the authenticated author", async () => {
  for (const body of ["x", "x".repeat(1000)])
    assert.equal(
      (
        await request("/posts", {
          method: "POST",
          body: { body, author_id: 999 },
        })
      ).status,
      201,
    );
  const inserted = state.calls.filter((call) => call.operation === "insert");
  assert.equal(inserted.length, 2);
  assert.ok(inserted.every((call) => call.data.author_id === 1));
});
test("[SQ-POST-003] requires a campus profile before a plan is created", async () => {
  state.noProfile = true;
  assert.equal(
    (await request("/posts", { method: "POST", body: { body: "Test plan" } }))
      .status,
    409,
  );
  assert.equal(
    state.calls.some((call) => call.operation === "insert"),
    false,
  );
});
test("[SQ-POST-004] another student cannot delete a plan, but a trusted admin can", async () => {
  assert.equal(
    (await request("/posts/3", { method: "DELETE", token: "student-b" }))
      .status,
    403,
  );
  assert.equal(
    state.calls.some((call) => call.operation === "delete"),
    false,
  );
  assert.equal(
    (await request("/posts/3", { method: "DELETE", token: "admin" })).status,
    204,
  );
});
test("[SQ-POST-005] a missing plan returns 404 and a denied database delete returns 403", async () => {
  state.postMissing = true;
  assert.equal((await request("/posts/999", { method: "DELETE" })).status, 404);
  state.postMissing = false;
  state.deleteBlocked = true;
  assert.equal((await request("/posts/3", { method: "DELETE" })).status, 403);
});
