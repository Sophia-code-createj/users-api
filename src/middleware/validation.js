import { HttpError } from "./errors.js";

export function userId(value) {
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 2147483647)
    throw new HttpError(400, "User ID must be a positive integer.");
  return Number(value);
}
export function validateId(req, res, next) {
  req.validatedId = userId(req.params.id);
  next();
}
export function validateProfile(req, res, next) {
  req.profileInput = profileBody(
    req.body,
    req.params.id === undefined ? null : userId(req.params.id),
  );
  next();
}
export function validatePost(req, res, next) {
  req.postInput = postBody(req.body);
  next();
}

export function profileBody(body, id = null) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new HttpError(400, "Send a JSON object with profile details.");
  function text(key, max, required = false) {
    const input = body[key] ?? "";
    if (typeof input !== "string")
      throw new HttpError(400, `${key} must be text.`);
    const value = input.trim();
    if ((required && !value) || value.length > max)
      throw new HttpError(
        400,
        `${key} must contain ${required ? 1 : 0}–${max} characters.`,
      );
    return value;
  }
  const year = body.graduation_year;
  if (
    year != null &&
    year !== "" &&
    (!["number", "string"].includes(typeof year) ||
      !/^\d{4}$/.test(String(year)) ||
      Number(year) < 1900 ||
      Number(year) > 2100)
  )
    throw new HttpError(400, "Graduation year must be between 1900 and 2100.");
  const dob = text("date_of_birth", 10);
  if (
    dob &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(dob) ||
      Number.isNaN(Date.parse(dob)) ||
      new Date(dob).toISOString().slice(0, 10) !== dob ||
      dob < "1900-01-01" ||
      dob > new Date().toISOString().slice(0, 10))
  )
    throw new HttpError(400, "Enter a valid date of birth in the past.");
  const interests = body.interests ?? [];
  if (
    !Array.isArray(interests) ||
    interests.length > 8 ||
    interests.some(
      (item) =>
        typeof item !== "string" || !item.trim() || item.trim().length > 40,
    )
  )
    throw new HttpError(
      400,
      "Choose up to eight interests, each under 40 characters.",
    );
  const contact = text("contact_email", 254);
  if (contact && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact))
    throw new HttpError(400, "Enter a valid contact email, or leave it blank.");
  return {
    p_first_name: text("first_name", 80, true),
    p_last_name: text("last_name", 80, true),
    p_major: text("major", 120),
    p_graduation_year: year == null || year === "" ? null : Number(year),
    p_bio: text("bio", 500),
    p_date_of_birth: dob || null,
    p_interests: [...new Set(interests.map((item) => item.trim()))],
    p_contact_email: contact,
    p_user_id: id,
  };
}

export function postBody(body) {
  if (
    !body ||
    typeof body.body !== "string" ||
    !body.body.trim() ||
    body.body.trim().length > 1000
  )
    throw new HttpError(400, "Write a post between 1 and 1000 characters.");
  return body.body.trim();
}
