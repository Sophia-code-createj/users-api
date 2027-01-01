import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { pool as admin, databaseConfig } from "../src/config/postgres.js";

test("migration and Supabase-style database privileges work in real PostgreSQL", async (t) => {
  // This suite creates a disposable database and must never target a hosted DB.
  assert.ok(
    ["localhost", "127.0.0.1", "::1"].includes(databaseConfig.host),
    "The disposable SQL test suite requires a loopback PostgreSQL host",
  );
  const name = `sidequest_a6_test_${randomUUID().replaceAll("-", "")}`;
  assert.match(name, /^sidequest_a6_test_[a-f0-9]{32}$/);
  await admin.query(
    "DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF; IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF; END $$",
  );
  await admin.query(`CREATE DATABASE "${name}"`);
  const db = new pg.Pool({ ...databaseConfig, database: name });
  const actor = await db.connect();
  t.after(async () => {
    actor.release();
    await db.end();
    await admin.query(`DROP DATABASE "${name}"`);
    await admin.end();
  });
  // Only this temporary test database contains a stub for Supabase's auth schema.
  // This tests SQL/RLS, not real signup, tokens, or a hosted Supabase project.
  await db.query(
    "CREATE SCHEMA auth; CREATE TABLE auth.users(id UUID PRIMARY KEY,email TEXT NOT NULL,raw_app_meta_data JSONB NOT NULL DEFAULT '{}',raw_user_meta_data JSONB NOT NULL DEFAULT '{}'); CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::UUID $$; GRANT USAGE ON SCHEMA auth TO anon, authenticated; GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;",
  );
  const sql = await readFile(
    new URL(
      "../supabase/migrations/202612290001_profiles_auth_posts.sql",
      import.meta.url,
    ),
    "utf8",
  );
  await t.test(
    "[SQ-DB-001] adapts an empty UUID workshop draft but preserves populated drafts",
    async () => {
      await db.query(
        "CREATE TABLE public.users(id UUID PRIMARY KEY DEFAULT gen_random_uuid(), first_name TEXT NOT NULL, last_name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW()); INSERT INTO public.users(first_name,last_name,email) VALUES ('Draft','Student','draft@example.com')",
      );
      await assert.rejects(db.query(sql), { code: "22023" });
      await db.query("ROLLBACK");
      assert.equal(
        (await db.query("SELECT email FROM public.users")).rows[0].email,
        "draft@example.com",
      );
      await db.query("TRUNCATE public.users");
      await db.query(sql);
      await db.query(sql);
      assert.equal(
        (
          await db.query(
            "SELECT data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='users' AND column_name='id'",
          )
        ).rows[0].data_type,
        "integer",
      );
    },
  );
  const alice = randomUUID(),
    bob = randomUUID(),
    administrator = randomUUID();
  await db.query(
    "INSERT INTO auth.users VALUES ($1,'alice@example.com','{}','{\"role\":\"admin\"}'),($2,'bob@example.com','{}','{}'),($3,'admin@example.com','{\"role\":\"admin\"}','{}')",
    [alice, bob, administrator],
  );
  async function asAccount(id) {
    await actor.query("RESET ROLE");
    await actor.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [
      id,
    ]);
    await actor.query("SET ROLE authenticated");
  }
  const save = (first, id = null, dob = "2000-01-02") =>
    actor.query(
      "SELECT public.save_my_profile($1,$2,$3,$4,$5,$6,$7,$8,$9) AS profile",
      [
        first,
        "Student",
        "Design",
        2029,
        "A joined biography.",
        dob,
        ["Coffee"],
        "contact@example.com",
        id,
      ],
    );
  let aliceId, bobId, postId;
  await t.test(
    "[SQ-DB-002] creates one-to-one profiles and owner-only private data atomically",
    async () => {
      await asAccount(alice);
      const result = (await save("Alice")).rows[0].profile;
      aliceId = result.id;
      assert.equal(result.user_profiles.id, aliceId);
      assert.equal(result.user_profiles.date_of_birth, "2000-01-02");
      assert.equal(result.email, "alice@example.com");
      await assert.rejects(save("Duplicate"), { code: "23505" });
      assert.equal(
        (await actor.query("SELECT public.is_admin() AS allowed")).rows[0]
          .allowed,
        false,
      );
      await asAccount(bob);
      bobId = (await save("Bob")).rows[0].profile.id;
    },
  );
  await t.test(
    "[SQ-DB-003] directory joins work while direct birth-date and account-email reads fail",
    async () => {
      assert.equal(
        (
          await actor.query(
            "SELECT u.id,p.bio FROM public.users u LEFT JOIN public.user_profiles p ON p.id=u.id",
          )
        ).rowCount,
        2,
      );
      await assert.rejects(
        actor.query("SELECT date_of_birth FROM public.user_profiles"),
        { code: "42501" },
      );
      await assert.rejects(actor.query("SELECT email FROM public.users"), {
        code: "42501",
      });
      const mine = (
        await actor.query("SELECT public.get_my_profile() AS profile")
      ).rows[0].profile;
      assert.equal(mine.id, bobId);
    },
  );
  await t.test(
    "[SQ-DB-004] prevents cross-account profile edits/deletes and rolls back invalid writes",
    async () => {
      await assert.rejects(save("Stolen", aliceId), { code: "42501" });
      await assert.rejects(
        actor.query("SELECT public.delete_profile($1)", [aliceId]),
        { code: "42501" },
      );
      await assert.rejects(save("Changed", bobId, "1800-01-01"), {
        code: "23514",
      });
      assert.equal(
        (await actor.query("SELECT public.get_my_profile() AS profile")).rows[0]
          .profile.first_name,
        "Bob",
      );
      await assert.rejects(
        actor.query("UPDATE public.users SET first_name='Bypass' WHERE id=$1", [
          aliceId,
        ]),
        { code: "42501" },
      );
    },
  );
  await t.test(
    "[SQ-DB-007] one-to-one keys and author foreign keys reject duplicate or orphan rows",
    async () => {
      await assert.rejects(
        db.query(
          "INSERT INTO public.user_profiles(id,bio) VALUES($1,'Duplicate')",
          [aliceId],
        ),
        { code: "23505" },
      );
      await assert.rejects(
        db.query(
          "INSERT INTO public.user_profiles(id,bio) VALUES(2147483647,'Orphan')",
        ),
        { code: "23503" },
      );
      await assert.rejects(
        db.query(
          "INSERT INTO public.posts(author_id,body) VALUES(2147483647,'Orphan plan')",
        ),
        { code: "23503" },
      );
      assert.equal(
        (
          await db.query(
            "SELECT count(*)::int AS count FROM public.user_profiles",
          )
        ).rows[0].count,
        2,
      );
    },
  );
  await t.test(
    "[SQ-DB-008] a failed first profile creation rolls back both tables",
    async () => {
      const fresh = randomUUID();
      await db.query(
        "INSERT INTO auth.users(id,email) VALUES($1,'new-student@example.test')",
        [fresh],
      );
      await asAccount(fresh);
      await assert.rejects(save("Must roll back", null, "1800-01-01"), {
        code: "23514",
      });
      assert.equal(
        (
          await db.query(
            "SELECT count(*)::int AS count FROM public.users WHERE auth_user_id=$1",
            [fresh],
          )
        ).rows[0].count,
        0,
      );
      assert.equal(
        (await actor.query("SELECT public.get_my_profile() AS profile")).rows[0]
          .profile,
        null,
      );
      assert.equal(
        (
          await db.query(
            "SELECT count(*)::int AS count FROM public.user_profiles",
          )
        ).rows[0].count,
        2,
      );
      await asAccount(bob);
    },
  );
  await t.test(
    "[SQ-DB-005] enforces post authorship with RLS and allows only the owner/admin to delete",
    async () => {
      await asAccount(alice);
      postId = (
        await actor.query(
          "INSERT INTO public.posts(author_id,body) VALUES($1,$2) RETURNING id",
          [aliceId, "Coffee after class?"],
        )
      ).rows[0].id;
      await assert.rejects(
        actor.query("INSERT INTO public.posts(author_id,body) VALUES($1,$2)", [
          bobId,
          "Impersonation",
        ]),
        { code: "42501" },
      );
      await asAccount(bob);
      assert.equal(
        (await actor.query("DELETE FROM public.posts WHERE id=$1", [postId]))
          .rowCount,
        0,
      );
      await asAccount(administrator);
      assert.equal(
        (await actor.query("SELECT public.is_admin() AS allowed")).rows[0]
          .allowed,
        true,
      );
      assert.equal(
        (await actor.query("DELETE FROM public.posts WHERE id=$1", [postId]))
          .rowCount,
        1,
      );
    },
  );
  await t.test(
    "[SQ-DB-009] trusted admin can delete another profile but cannot edit it or delete its Auth account",
    async () => {
      await asAccount(bob);
      await actor.query(
        "INSERT INTO public.posts(author_id,body) VALUES($1,'Bob plan')",
        [bobId],
      );
      await asAccount(administrator);
      await assert.rejects(save("Admin must not edit Bob", bobId), {
        code: "42501",
      });
      assert.equal(
        (
          await actor.query("SELECT public.delete_profile($1) AS removed", [
            bobId,
          ])
        ).rows[0].removed,
        true,
      );
      assert.equal(
        (
          await db.query(
            "SELECT count(*)::int AS count FROM public.user_profiles WHERE id=$1",
            [bobId],
          )
        ).rows[0].count,
        0,
      );
      assert.equal(
        (
          await db.query(
            "SELECT count(*)::int AS count FROM public.posts WHERE author_id=$1",
            [bobId],
          )
        ).rows[0].count,
        0,
      );
      assert.equal(
        (
          await db.query(
            "SELECT count(*)::int AS count FROM auth.users WHERE id=$1",
            [bob],
          )
        ).rows[0].count,
        1,
      );
    },
  );
  await t.test(
    "[SQ-DB-006] cascades owned profiles/posts and refuses anonymous access",
    async () => {
      await asAccount(alice);
      await actor.query(
        "INSERT INTO public.posts(author_id,body) VALUES($1,$2)",
        [aliceId, "A final plan."],
      );
      assert.equal(
        (
          await actor.query("SELECT public.delete_profile($1) AS removed", [
            aliceId,
          ])
        ).rows[0].removed,
        true,
      );
      await actor.query("RESET ROLE");
      assert.equal(
        (
          await actor.query("SELECT * FROM public.user_profiles WHERE id=$1", [
            aliceId,
          ])
        ).rowCount,
        0,
      );
      assert.equal(
        (
          await actor.query("SELECT * FROM public.posts WHERE author_id=$1", [
            aliceId,
          ])
        ).rowCount,
        0,
      );
      await actor.query("SET ROLE anon");
      await assert.rejects(actor.query("SELECT id FROM public.users"), {
        code: "42501",
      });
      await assert.rejects(actor.query("SELECT public.get_my_profile()"), {
        code: "42501",
      });
      await assert.rejects(actor.query("SELECT id FROM public.user_profiles"), {
        code: "42501",
      });
      await assert.rejects(actor.query("SELECT id FROM public.posts"), {
        code: "42501",
      });
      await assert.rejects(
        actor.query("SELECT public.delete_profile($1)", [bobId]),
        { code: "42501" },
      );
      await actor.query("RESET ROLE");
    },
  );
});
