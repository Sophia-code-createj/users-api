import express from "express";
import { createUserClient, isSupabaseConfigured } from "./config/supabase.js";
import { allowOrigins } from "./middleware/cors.js";
import { requireAuth } from "./middleware/auth.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { usersRouter } from "./routers/users.js";
import { postsRouter } from "./routers/posts.js";
import { adminRouter } from "./routers/admin.js";

export function createApp({
  clientFactory = createUserClient,
  origins = ["http://localhost:5173", "http://127.0.0.1:5173"],
} = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use(allowOrigins(origins));
  app.use(express.json({ limit: "20kb" }));
  app.get("/health", (req, res) =>
    res.json({
      status: "ok",
      service: "supabase",
      configured: isSupabaseConfigured(),
    }),
  );
  app.use(requireAuth(clientFactory));
  app.use("/users", usersRouter);
  app.use("/posts", postsRouter);
  app.use("/admin", adminRouter);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
