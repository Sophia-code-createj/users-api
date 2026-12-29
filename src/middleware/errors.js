export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function resultData(result) {
  if (!result.error) return result.data;
  const code = result.error.code;
  if (code === "23505")
    throw new HttpError(409, "Your account or email already has a profile.");
  if (code === "42501")
    throw new HttpError(
      403,
      "You do not have permission to change this content.",
    );
  if (
    ["22023", "22007", "22008", "23514", "23502", "22P02", "22001"].includes(
      code,
    )
  )
    throw new HttpError(
      400,
      "Some profile details are invalid. Check the fields and try again.",
    );
  if (code === "PGRST116")
    throw new HttpError(404, "This profile could not be found.");
  console.error("Supabase request failed:", code || "NETWORK_ERROR");
  throw new HttpError(
    503,
    "The directory service is unavailable. Please try again.",
  );
}
export const notFound = (req, res) =>
  res.status(404).json({ error: "Endpoint not found." });
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error.type === "entity.parse.failed")
    return res.status(400).json({ error: "Request body must be valid JSON." });
  if (error.type === "entity.too.large")
    return res.status(413).json({ error: "Request is too large." });
  const status = error.status || 500;
  if (status >= 500)
    console.error(
      "API request failed:",
      status,
      error.code || "UPSTREAM_OR_INTERNAL_ERROR",
    );
  res
    .status(status)
    .json({
      error:
        status < 500 || status === 503
          ? error.message
          : "The service is unavailable. Please try again.",
    });
}
