import cors from "cors";
import { HttpError } from "./errors.js";

export function allowOrigins(origins) {
  return cors({
    origin(origin, callback) {
      if (!origin || origins.includes(origin)) return callback(null, true);
      callback(
        new HttpError(403, "This website is not allowed to access the API."),
      );
    },
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type"],
  });
}
