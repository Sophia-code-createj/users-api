import { resultData } from "../middleware/errors.js";

export async function stats(req, res) {
  const results = await Promise.all(
    ["users", "user_profiles", "posts"].map((table) =>
      req.auth.client.from(table).select("id", { count: "exact", head: true }),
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
}
