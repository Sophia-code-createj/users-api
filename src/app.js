import express from "express";
import cors from "cors";
import { HttpError, userBody, userId } from "./validation.js";

export function createApp(
  database,
  origins = ["http://localhost:5173", "http://127.0.0.1:5173"],
) {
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

  app.get("/health", async (req, res) => {
    await database.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  });

  app.get("/users", async (req, res) => {
    const { rows } = await database.query("SELECT * FROM users ORDER BY id");
    res.json(rows);
  });

  app.get("/users/:id", async (req, res) => {
    const { rows } = await database.query("SELECT * FROM users WHERE id = $1", [
      userId(req.params.id),
    ]);
    if (!rows.length)
      throw new HttpError(404, "This student profile could not be found.");
    res.json(rows[0]);
  });

  app.post("/users", async (req, res) => {
    const { rows } = await database.query(
      "INSERT INTO users (first_name, last_name, email, bio, major, graduation_year) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *",
      userBody(req.body),
    );
    res.status(201).location(`/users/${rows[0].id}`).json(rows[0]);
  });

  app.put("/users/:id", async (req, res) => {
    const id = userId(req.params.id);
    const { rows } = await database.query(
      "UPDATE users SET first_name=$1, last_name=$2, email=$3, bio=$4, major=$5, graduation_year=$6, updated_at=NOW() WHERE id=$7 RETURNING *",
      [...userBody(req.body), id],
    );
    if (!rows.length)
      throw new HttpError(404, "This student profile could not be found.");
    res.json(rows[0]);
  });

  app.delete("/users/:id", async (req, res) => {
    const result = await database.query(
      "DELETE FROM users WHERE id=$1 RETURNING id",
      [userId(req.params.id)],
    );
    if (!result.rowCount)
      throw new HttpError(404, "This student profile could not be found.");
    res.status(204).end();
  });

  app.use((req, res) => res.status(404).json({ error: "Endpoint not found." }));
  // Express 5 forwards rejected async handlers here; no raw SQL or secrets reach clients.
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.code === "23505")
      return res
        .status(409)
        .json({ error: "This email address already has a profile." });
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
            : "The database is temporarily unavailable. Please try again.",
      });
  });
  return app;
}
