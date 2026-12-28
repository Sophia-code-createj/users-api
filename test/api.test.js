import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { once } from "node:events";
import pg from "pg";
import { createApp } from "../src/app.js";
import { databaseConfig, pool as admin } from "../src/db.js";

test("Express API works against real PostgreSQL in an isolated temporary schema", async (t) => {
  const schema = `sidequest_test_${randomUUID().replaceAll("-", "")}`;
  // This name is generated here, never supplied by a request or user input.
  assert.match(schema, /^sidequest_test_[a-f0-9]{32}$/);
  await admin.query(`CREATE SCHEMA "${schema}"`);
  const database = new pg.Pool({
    ...databaseConfig,
    options: `-c search_path=${schema}`,
  });
  let server;
  t.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    await database.end();
    await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
    await admin.end();
  });
  await database.query(
    await readFile(new URL("../sql/schema.sql", import.meta.url), "utf8"),
  );
  server = createApp(database).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const input = {
    first_name: "Test",
    last_name: "Student",
    email: "api-test@example.com",
    bio: "Original bio",
    major: "Design",
    graduation_year: 2029,
  };
  const json = (method, body) => ({
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let id;

  await t.test(
    "health checks the actual database and GET starts empty",
    async () => {
      assert.deepEqual(await (await fetch(`${base}/health`)).json(), {
        status: "ok",
        database: "connected",
      });
      assert.deepEqual(await (await fetch(`${base}/users`)).json(), []);
    },
  );
  await t.test(
    "POST creates a persistent row and GET returns the full schema",
    async () => {
      const response = await fetch(
        `${base}/users`,
        json("POST", { ...input, email: "API-Test@Example.com" }),
      );
      assert.equal(response.status, 201);
      const user = await response.json();
      id = user.id;
      assert.equal(user.email, input.email);
      assert.equal(response.headers.get("location"), `/users/${id}`);
      assert.ok(user.created_at && user.updated_at);
      assert.equal(
        (await database.query("SELECT first_name FROM users WHERE id=$1", [id]))
          .rows[0].first_name,
        input.first_name,
      );
      assert.equal((await (await fetch(`${base}/users`)).json()).length, 1);
      assert.equal((await (await fetch(`${base}/users/${id}`)).json()).id, id);
    },
  );
  await t.test(
    "unique email is case insensitive and conflicts return 409",
    async () => {
      const response = await fetch(
        `${base}/users`,
        json("POST", { ...input, email: "API-TEST@example.com" }),
      );
      assert.equal(response.status, 409);
      assert.match((await response.json()).error, /already has a profile/);
    },
  );
  await t.test(
    "PUT persists edits, supports optional fields, and treats SQL-like text as data",
    async () => {
      const response = await fetch(
        `${base}/users/${id}`,
        json("PUT", {
          ...input,
          first_name: "O'Neil",
          bio: "'; DROP TABLE users; --",
          graduation_year: null,
        }),
      );
      assert.equal(response.status, 200);
      const user = await response.json();
      assert.equal(user.first_name, "O'Neil");
      assert.equal(user.bio, "'; DROP TABLE users; --");
      assert.equal(user.graduation_year, null);
      assert.equal(
        (await database.query("SELECT COUNT(*) FROM users")).rows[0].count,
        "1",
      );
    },
  );
  await t.test(
    "rejects invalid bodies, identifiers, JSON and oversized requests",
    async () => {
      for (const body of [
        { ...input, first_name: " " },
        { ...input, email: "not-an-email" },
        { ...input, graduation_year: 9999 },
        { ...input, graduation_year: [] },
        { ...input, bio: "a".repeat(501) },
        [],
      ]) {
        assert.equal(
          (await fetch(`${base}/users`, json("POST", body))).status,
          400,
        );
      }
      assert.equal((await fetch(`${base}/users/not-a-number`)).status, 400);
      assert.equal((await fetch(`${base}/users/2147483648`)).status, 400);
      assert.equal(
        (
          await fetch(`${base}/users`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{bad",
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await fetch(
            `${base}/users`,
            json("POST", { ...input, bio: "a".repeat(30_000) }),
          )
        ).status,
        413,
      );
    },
  );
  await t.test(
    "handles missing rows and only allows configured browser origins",
    async () => {
      for (const method of ["GET", "PUT", "DELETE"]) {
        assert.equal(
          (
            await fetch(
              `${base}/users/2147483647`,
              method === "PUT" ? json(method, input) : { method },
            )
          ).status,
          404,
        );
      }
      const allowed = await fetch(`${base}/users`, {
        headers: { Origin: "http://127.0.0.1:5173" },
      });
      assert.equal(
        allowed.headers.get("access-control-allow-origin"),
        "http://127.0.0.1:5173",
      );
      assert.equal(
        (
          await fetch(`${base}/users`, {
            headers: { Origin: "https://unrelated.example" },
          })
        ).status,
        403,
      );
      assert.equal((await fetch(`${base}/not-a-route`)).status, 404);
    },
  );
  await t.test(
    "DELETE removes only the requested row and returns 204",
    async () => {
      const response = await fetch(`${base}/users/${id}`, { method: "DELETE" });
      assert.equal(response.status, 204);
      assert.equal(await response.text(), "");
      assert.deepEqual(await (await fetch(`${base}/users`)).json(), []);
    },
  );
});
