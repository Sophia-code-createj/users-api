import { HttpError, resultData } from "../middleware/errors.js";
import { DIRECTORY_FIELDS } from "./fields.js";

export async function listUsers(req, res) {
  res.json(
    resultData(
      await req.auth.client.from("users").select(DIRECTORY_FIELDS).order("id"),
    ),
  );
}
export async function getMyProfile(req, res) {
  const profile = resultData(await req.auth.client.rpc("get_my_profile"));
  if (!profile)
    throw new HttpError(404, "Create your campus profile to get started.");
  res.json(profile);
}
export async function getUser(req, res) {
  const profile = resultData(
    await req.auth.client
      .from("users")
      .select(DIRECTORY_FIELDS)
      .eq("id", req.validatedId)
      .maybeSingle(),
  );
  if (!profile)
    throw new HttpError(404, "This student profile could not be found.");
  res.json(profile);
}
export async function createUser(req, res) {
  const profile = resultData(
    await req.auth.client.rpc("save_my_profile", req.profileInput),
  );
  res.status(201).location(`/users/${profile.id}`).json(profile);
}
export async function updateUser(req, res) {
  res.json(
    resultData(await req.auth.client.rpc("save_my_profile", req.profileInput)),
  );
}
export async function deleteUser(req, res) {
  const removed = resultData(
    await req.auth.client.rpc("delete_profile", { p_user_id: req.validatedId }),
  );
  if (!removed)
    throw new HttpError(404, "This student profile could not be found.");
  res.status(204).end();
}
