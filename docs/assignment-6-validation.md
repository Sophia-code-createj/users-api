# Assignment 6 verification status

Checked on 2026-12-29.

## Hosted project and configuration

- Supabase project SideQuest exists on the Free plan.
- The complete schema migration returned Success in the project's SQL Editor.
- Table Editor shows users, user_profiles and posts, with four fictional profile records.
- Both ignored local environment files contain the project's URL and publishable key.
- The backend uses the publishable key and each caller's verified session, preserving database policies.
- GET /auth/v1/settings on the real project returned 200: email signup enabled, signup allowed, email confirmation required.
- A direct anonymous Data API read of users returned 401 / PostgreSQL permission error 42501.
- The running Express API returns 200 with configured:true at /health and 401 at /users/profiles without a session.
- The user completed a real SideQuest sign-in. The authenticated React directory displayed all four hosted profiles and their joined biographies, verifying the core Auth → Express → Supabase joined-query → React flow.

## Local automated checks

- 8 API/SDK fixture checks passed.
- 7 real PostgreSQL migration/permission checks passed, including preservation of populated UUID drafts.
- 10 isolated frontend browser fixture checks passed.
- Frontend lint and production build passed.
- The original Assignment 5 database is preserved.

The authenticated hosted directory was verified separately in the real signed-in browser. Local fixture tests do not prove hosted writes or all live authorization cases.

## Remaining live checks

- Confirm the Auth Site URL and redirect allowlist. The Supabase dashboard currently loads as a blank page in Chrome; these settings have not been verified or changed in this session.
- Verify own-profile creation/editing and posts against the hosted database.
- Capture Supabase schema screenshots for the submission.
- Update both PRs from draft only after those live checks pass.

Further browser verification is currently blocked by stale or blank page content returned by the computer-use connection. The window address/title changes while its content still describes the previous page. The local frontend and API continue to respond to HTTP requests. This is not treated as a verified profile/post write failure or success.

The read-only authenticated verification command is npm run test:supabase. It requires a dedicated confirmed account configured through SUPABASE_TEST_EMAIL and SUPABASE_TEST_PASSWORD in the ignored backend .env. No passwords or session tokens belong in this file or a PR.
