# Assignment 6 submission checklist

The implementation and main hosted flows are verified. Both PRs already target main and remain unmerged.

## Finish in Supabase

Open the SideQuest project: https://supabase.com/dashboard/project/nvopnbrmqcugbyzatumm

1. Authentication → URL Configuration: verify Site URL is `http://127.0.0.1:5173`. Verify the redirect allowlist contains both `http://127.0.0.1:5173/login` and `http://localhost:5173/login`. Save only if a correction is needed. Keep email confirmation enabled.
2. Table Editor → user_profiles → Definition: capture the schema showing its columns and the primary-key/foreign-key relationship from `user_profiles.id` to `users.id`.
3. Table Editor → posts → Definition: capture the schema showing `posts.author_id` references `users.id`.
4. Optionally capture Database → Schema Visualizer with users, user_profiles and posts together.

On a Mac, Command+Shift+4 lets you capture only the relevant schema panel. Keep passwords, API secret keys, login email addresses, and bearer tokens outside the screenshots.

Put the schema images under `docs/screenshots/`, commit them on the backend hw-6 branch, and include them in the backend PR description. The screenshots have not been captured by the agent: the computer-use connection intermittently returned stale or blank page content.

## Existing pull requests

- Backend: https://github.com/Sophia-code-createj/users-api/pull/2
- Frontend: https://github.com/Sophia-code-createj/sidequest/pull/4

After the screenshot and redirect checks, update their pending-check notes and mark them Ready for review. Keep the branches unmerged unless you choose to merge them later. No duplicate PR is needed.

## Results already recorded

See [the verification record](assignment-6-validation.md) for the live sign-in, hosted joined profiles, demo profile create/edit, author-linked post, anonymous/invalid-session denial, and the 25 local automated checks.

The dedicated automated cloud script is optional additional verification and still needs a separate confirmed test account. Do not commit its password or any .env file.
