export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function userId(value) {
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 2147483647) {
    throw new HttpError(400, "User ID must be a positive integer.");
  }
  return Number(value);
}

export function userBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new HttpError(400, "Send a JSON object with user details.");
  function text(key, max, required = false) {
    if (body[key] === undefined && !required) return "";
    if (typeof body[key] !== "string")
      throw new HttpError(400, `${key} must be text.`);
    const value = body[key].trim();
    if ((required && !value) || value.length > max)
      throw new HttpError(
        400,
        `${key} must contain ${required ? "1" : "0"}–${max} characters.`,
      );
    return value;
  }
  const firstName = text("first_name", 80, true);
  const lastName = text("last_name", 80, true);
  const email = text("email", 254, true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new HttpError(400, "Enter a valid email address.");
  let year = body.graduation_year;
  if (year === "" || year === undefined || year === null) year = null;
  else {
    if (!["number", "string"].includes(typeof year))
      throw new HttpError(400, "Graduation year must be a year or null.");
    if (
      !/^\d{4}$/.test(String(year)) ||
      Number(year) < 1900 ||
      Number(year) > 2100
    )
      throw new HttpError(
        400,
        "Graduation year must be between 1900 and 2100.",
      );
    year = Number(year);
  }
  return [
    firstName,
    lastName,
    email,
    text("bio", 500),
    text("major", 120),
    year,
  ];
}
