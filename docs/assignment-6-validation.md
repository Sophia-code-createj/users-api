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
- Created the clearly labeled SideQuest Demo profile (ID 5) through the real app. A fresh browser tab retrieved its saved biography from the hosted database, confirming profile creation and persistence. The account owner sees Edit/Delete controls.
- Loaded the saved profile editor and submitted an updated biography through the real PUT route; the application returned to the saved profile.
- Created a clearly labeled demonstration campus post through the real app. The response displayed its joined author, SideQuest Demo, and the author's remove control.
- A later live API smoke check returned 200 for /health, 401 for an invalid bearer session, and 200 for the project's Auth settings endpoint.

## Local automated checks

- 8 API/SDK fixture checks passed.
- 7 real PostgreSQL migration/permission checks passed, including preservation of populated UUID drafts.
- 10 isolated frontend browser fixture checks passed.
- Frontend lint and production build passed.
- The original Assignment 5 database is preserved.

The hosted directory and profile/post writes were verified separately in the real signed-in browser. Local fixture tests do not prove all live authorization cases; destructive deletes and elevated-role/private-column checks were not repeated against the hosted account.

## Remaining live checks

- Confirm the Auth Site URL and redirect allowlist. The Supabase dashboard currently loads as a blank page in Chrome; these settings have not been verified or changed in this session.
- Optional: repeat fresh-page reads of the edited biography and created post, and run the dedicated automated cloud script with a separate test account.
- Capture Supabase schema screenshots for the submission.
- Update both PRs from draft only after those live checks pass.

Remaining UI verification is currently blocked by intermittent stale or blank page content from the computer-use connection. The window address/title can change while its content still describes the previous page. The local frontend and API continue to respond to HTTP requests. The user's own browser opens the profile form normally. Only the hosted operations actually observed above are marked verified.

The development account currently has a clearly labeled SideQuest Demo profile (ID 5) and one demonstration post, left available for the user to review or edit. No real birth date or public contact address was added.

The read-only authenticated verification command is npm run test:supabase. It requires a dedicated confirmed account configured through SUPABASE_TEST_EMAIL and SUPABASE_TEST_PASSWORD in the ignored backend .env. No passwords or session tokens belong in this file or a PR.
