import express from "express";
import cors from "cors";
import { HttpError, userId } from "./validation.js";
import {
  authenticate,
  createUserClient,
  DIRECTORY_FIELDS,
  isSupabaseConfigured,
  POST_FIELDS,
  resultData,
} from "./supabase.js";
import { postBody, profileBody } from "./profile-validation.js";

export function createApp({
  clientFactory = createUserClient,
  origins = ["http://localhost:5173", "http://127.0.0.1:5173"],
} = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || origins.includes(origin)) return callback(null, true);
        callback(
          new HttpError(403, "This website is not allowed to access the API."),
        );
      },
      methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    }),
  );
  app.use(express.json({ limit: "20kb" }));
  app.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.get("/health", (req, res) =>
    res.json({
      status: "ok",
      service: "supabase",
      configured: isSupabaseConfigured(),
    }),
  );
  app.use(async (req, res, next) => {
    req.auth = await authenticate(req, clientFactory);
    next();
  });

  async function directory(req, res) {
    const data = resultData(
      await req.auth.client.from("users").select(DIRECTORY_FIELDS).order("id"),
    );
    res.json(data);
  }
  // Literal paths must precede /users/:id so 'profiles' and 'me' are not parsed as IDs.
  app.get("/users/profiles", directory);
  app.get("/users", directory);
  app.get("/users/me", async (req, res) => {
    const profile = resultData(await req.auth.client.rpc("get_my_profile"));
    if (!profile)
      throw new HttpError(404, "Create your campus profile to get started.");
    res.json(profile);
  });
  app.get("/users/:id", async (req, res) => {
    const profile = resultData(
      await req.auth.client
        .from("users")
        .select(DIRECTORY_FIELDS)
        .eq("id", userId(req.params.id))
        .maybeSingle(),
    );
    if (!profile)
      throw new HttpError(404, "This student profile could not be found.");
    res.json(profile);
  });
  app.post("/users", async (req, res) => {
    const profile = resultData(
      await req.auth.client.rpc("save_my_profile", profileBody(req.body)),
    );
    res.status(201).location(`/users/${profile.id}`).json(profile);
  });
  app.put("/users/:id", async (req, res) =>
    res.json(
      resultData(
        await req.auth.client.rpc(
          "save_my_profile",
          profileBody(req.body, userId(req.params.id)),
        ),
      ),
    ),
  );
  app.delete("/users/:id", async (req, res) => {
    const removed = resultData(
      await req.auth.client.rpc("delete_profile", {
        p_user_id: userId(req.params.id),
      }),
    );
    if (!removed)
      throw new HttpError(404, "This student profile could not be found.");
    res.status(204).end();
  });

  app.get("/posts", async (req, res) =>
    res.json(
      resultData(
        await req.auth.client
          .from("posts")
          .select(POST_FIELDS)
          .order("created_at", { ascending: false })
          .limit(100),
      ),
    ),
  );
  app.post("/posts", async (req, res) => {
    const body = postBody(req.body);
    const profile = resultData(await req.auth.client.rpc("get_my_profile"));
    if (!profile)
      throw new HttpError(409, "Create your profile before posting a plan.");
    const post = resultData(
      await req.auth.client
        .from("posts")
        .insert({ author_id: profile.id, body })
        .select(POST_FIELDS)
        .single(),
    );
    res.status(201).json(post);
  });
  app.delete("/posts/:id", async (req, res) => {
    const id = userId(req.params.id);
    const post = resultData(
      await req.auth.client
        .from("posts")
        .select("id,author_id,author:users(auth_user_id)")
        .eq("id", id)
        .maybeSingle(),
    );
    if (!post) throw new HttpError(404, "This post could not be found.");
    if (!req.auth.isAdmin && post.author?.auth_user_id !== req.auth.user.id)
      throw new HttpError(403, "You can only delete your own posts.");
    const removed = resultData(
      await req.auth.client.from("posts").delete().eq("id", id).select("id"),
    );
    if (!removed.length)
      throw new HttpError(
        403,
        "You do not have permission to delete this post.",
      );
    res.status(204).end();
  });
  app.get("/admin/stats", async (req, res) => {
    if (!req.auth.isAdmin)
      throw new HttpError(403, "Administrator access is required.");
    const results = await Promise.all(
      ["users", "user_profiles", "posts"].map((table) =>
        req.auth.client
          .from(table)
          .select("id", { count: "exact", head: true }),
      ),
    );
    results.forEach(resultData);
    res.json(
      Object.fromEntries(
        ["users", "profiles", "posts"].map((key, index) => [
          key,
          results[index].count,
        ]),
      ),
    );
  });

  app.use((req, res) => res.status(404).json({ error: "Endpoint not found." }));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === "entity.parse.failed")
      return res
        .status(400)
        .json({ error: "Request body must be valid JSON." });
    if (error.type === "entity.too.large")
      return res.status(413).json({ error: "Request is too large." });
    const status = error.status || 500;
    if (status >= 500)
      console.error("API request failed:", error.code || "INTERNAL_ERROR");
    res
      .status(status)
      .json({
        error:
          status < 500
            ? error.message
            : error.status === 503
              ? error.message
              : "The service is unavailable. Please try again.",
      });
  });
  return app;
}
