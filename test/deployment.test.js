import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { serverConfig } from "../src/config/env.js";
import { createApp } from "../src/app.js";

const production = {
  NODE_ENV: "production",
  PORT: "10000",
  HOST: "127.0.0.1",
  CLIENT_ORIGINS:
    "https://sidequest-fixture.web.app,https://sidequest-fixture.firebaseapp.com",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture",
};

test("[SQ-DEP-001] production honors the platform port and listens on all interfaces", () => {
  assert.deepEqual(serverConfig(production), {
    port: 10000,
    host: "0.0.0.0",
    origins: [
      "https://sidequest-fixture.web.app",
      "https://sidequest-fixture.firebaseapp.com",
    ],
  });
  assert.equal(serverConfig({}).host, "127.0.0.1");
});

test("[SQ-DEP-002] production fails clearly for missing service configuration and unsafe origins", () => {
  for (const change of [
    { PORT: "not-a-port" },
    { CLIENT_ORIGINS: "" },
    { CLIENT_ORIGINS: "*" },
    { CLIENT_ORIGINS: "http://localhost:5173" },
    { SUPABASE_URL: "" },
    { SUPABASE_PUBLISHABLE_KEY: "sb_secret_fixture" },
  ])
    assert.throws(() => serverConfig({ ...production, ...change }));
});

test("[SQ-DEP-003] Firebase preflights work while another site's requests are rejected", async (t) => {
  const origin = "https://sidequest-fixture.web.app";
  const server = createApp({
    origins: [origin],
    clientFactory() {
      throw new Error("Preflight must not need authentication");
    },
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;
  const preflight = await fetch(`${url}/users/profiles`, {
    method: "OPTIONS",
    headers: {
      Origin: origin,
      "Access-Control-Request-Method": "GET",
      "Access-Control-Request-Headers": "authorization",
    },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), origin);
  assert.match(
    preflight.headers.get("access-control-allow-headers"),
    /Authorization/i,
  );
  const signedOut = await fetch(`${url}/users/profiles`, {
    headers: { Origin: origin },
  });
  assert.equal(signedOut.status, 401);
  assert.equal(signedOut.headers.get("access-control-allow-origin"), origin);
  const rejected = await fetch(`${url}/health`, {
    headers: { Origin: "https://another-project.web.app" },
  });
  assert.equal(rejected.status, 403);
  assert.equal(rejected.headers.get("access-control-allow-origin"), null);
});

test("[SQ-DEP-004] the production entry point actually starts with a platform-supplied port", async (t) => {
  const reservation = createServer().listen(0, "127.0.0.1");
  await once(reservation, "listening");
  const port = reservation.address().port;
  await new Promise((resolve) => reservation.close(resolve));
  const child = spawn(process.execPath, ["src/index.js"], {
    cwd: new URL("../", import.meta.url),
    env: {
      ...process.env,
      ...production,
      PORT: String(port),
      PGHOST: "",
      PGPORT: "",
      PGDATABASE: "",
      PGUSER: "",
      PGPASSWORD: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, "exit");
      child.kill("SIGTERM");
      await exited;
    }
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Production server did not start")),
      10000,
    );
    child.stdout.on("data", (data) => {
      if (String(data).includes(`0.0.0.0:${port}`)) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("exit", () => {
      clearTimeout(timer);
      reject(new Error("Production server exited before startup"));
    });
  });
  const response = await fetch(`http://127.0.0.1:${port}/health`);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).configured, true);
});
