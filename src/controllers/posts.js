import { HttpError, resultData } from "../middleware/errors.js";
import { POST_FIELDS } from "./fields.js";

export async function listPosts(req, res) {
  res.json(
    resultData(
      await req.auth.client
        .from("posts")
        .select(POST_FIELDS)
        .order("created_at", { ascending: false })
        .limit(100),
    ),
  );
}
export async function createPost(req, res) {
  const profile = resultData(await req.auth.client.rpc("get_my_profile"));
  if (!profile)
    throw new HttpError(409, "Create your profile before posting a plan.");
  const post = resultData(
    await req.auth.client
      .from("posts")
      .insert({ author_id: profile.id, body: req.postInput })
      .select(POST_FIELDS)
      .single(),
  );
  res.status(201).json(post);
}
export async function deletePost(req, res) {
  const id = req.validatedId;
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
    throw new HttpError(403, "You do not have permission to delete this post.");
  res.status(204).end();
}
