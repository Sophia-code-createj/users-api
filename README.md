# SideQuest API — Assignment 6

Express + Supabase JavaScript client, joined user profiles, Supabase Auth, owner permissions, and campus posts.

**Status: Assignment 6 is implemented and the main hosted flows are verified.** Real Supabase sign-in, joined profile browsing, profile creation/editing, and a campus post with its joined author work. Anonymous and invalid-session reads are denied. Auth redirect settings and the submission screenshots remain to be checked. The server does not substitute fake authentication or fall back to the old database.

Work is on `hw-6`, branched from Assignment 5. Assignment 5 and its working PostgreSQL CRUD API remain on `hw-5`; the backend `main` still has no code files.

## Connect and run

Follow [the complete setup checklist](docs/assignment-6-setup.md):

1. Select/create a Supabase project and apply `supabase/migrations/202612290001_profiles_auth_posts.sql`.
2. Optionally run `supabase/seed.sql` for the four fictional campus examples.
3. Add the project URL and publishable key to the ignored backend `.env` as `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`.
4. Configure email/password Auth and localhost login redirects in the project.

```sh
npm ci
npm run setup:env
npm run dev
```

The environment setup preserves existing values. If `.env` already exists, append any missing Supabase variables from `.env.example`. Do not use a service-role/secret key: runtime queries forward the signed-in user's token so database policies apply.

The frontend is [SideQuest, hw-6](https://github.com/Sophia-code-createj/sidequest/tree/hw-6). Both dev servers should run in separate terminals. API URL: http://127.0.0.1:3001.

Supabase provides a PostgreSQL database inside its project. This migration can extend an existing Assignment 5 users table there, or create its structure in a new project. The old local Docker database is preserved; no local records are silently uploaded. The earlier `db:*` scripts are retained for legacy Assignment 5 setup, not for provisioning Supabase Auth.

The migration also accepts an empty UUID workshop draft table and adapts it to Assignment 5's integer IDs. It refuses to convert a populated UUID table, preserving its rows for an explicit data migration.

## What changed

- `users.auth_user_id` connects a campus profile to the Supabase Auth UUID.
- `user_profiles.id` is a primary key and a foreign key to `users.id`, enforcing one-to-one profiles. It adds date of birth, biography, interests, and an optional public contact address.
- `posts.author_id` connects each plan to its author. Deleting a campus profile cascades its profile details and posts.
- `GET /users/profiles` uses `.from('users').select('...,user_profiles(...)')`. The frontend displays the returned joined biography and interests.
- All user routes use Supabase queries or RPC calls. Profile writes use an atomic RPC across both tables, with `auth.uid()` ownership checks.
- `supabase.auth.getUser(token)` validates the bearer token before protected requests.
- Database RLS, column privileges, and function permissions enforce owner/admin rules even outside the UI.
- Login emails and birthdays are private. Only the owner RPC returns them; directory queries return a deliberately shared contact address instead.

| Endpoint | Access |
| --- | --- |
| `GET /health` | Public API/configuration health; not a live database health claim |
| `GET /users/profiles`, `GET /users` | Authenticated joined directory |
| `GET /users/me` | Own private profile |
| `GET /users/:id` | Authenticated directory profile |
| `POST /users` | Create one own campus profile |
| `PUT /users/:id` | Edit own profile |
| `DELETE /users/:id` | Owner/admin |
| `GET /posts` | Authenticated posts with author names |
| `POST /posts` | Authenticated account with a campus profile |
| `DELETE /posts/:id` | Author/admin |
| `GET /admin/stats` | Admin only |

Administrator access comes from trusted `app_metadata.role`, not user-editable signup metadata. There is no public admin promotion endpoint.

## Verification

See [the current verification record](docs/assignment-6-validation.md) for hosted observations and the remaining account/configuration checks.

```sh
npm test           # 8 HTTP/SDK checks with an explicit Auth/PostgREST fixture server
npm run test:db    # 7 real PostgreSQL checks, including empty/populated UUID draft handling
npm run test:supabase
```

The first two commands passed locally. SQL tests create a separate temporary database and a test-only auth-schema stub, then remove that database. They do not prove real Supabase Auth works and do not modify the Assignment 5 users table.

`test:supabase` is the **live authenticated** check. The project URL and publishable key are configured locally; a dedicated confirmed test account is still required. Add `SUPABASE_TEST_EMAIL` and `SUPABASE_TEST_PASSWORD` to the ignored backend `.env`. Start the API, then run it to verify real Auth, the protected joined endpoint, private-column restrictions, and the admin guard. Credentials/tokens are not printed. The script reads data and signs out only its test session.

The frontend additionally passed 10 browser fixture tests, a production build, and lint. Real browser checks separately verified the hosted joined directory, creation and fresh-tab retrieval of profile 5 (SideQuest Demo), updating its biography, and creating a demonstration post with that author. Destructive delete and admin/private-column cases passed locally but have not been repeated against the hosted account.

## Main files

- `src/app.js`: protected Express routes using Supabase.
- `src/supabase.js`: per-request client, Auth validation, shared query selections, and errors.
- `src/profile-validation.js`: profile/post request validation.
- `supabase/migrations/`: schema, one-to-one relationships, RLS, private columns, and atomic functions.
- `docs/assignment-6-setup.md`: project configuration and permission details.
- `test/`: HTTP/SDK fixtures and real local PostgreSQL privilege tests.

## Key takeaways and challenges

Foreign keys describe relationships that Supabase can embed in one API query. Authentication establishes an account, while ownership policies decide which records it may change. Private fields need column privileges as well as row policies. The profile save RPC keeps changes to both tables in one transaction.

The hosted project is provisioned and connected, and the real account, profile, and post flows work. The computer-use connection intermittently returns stale or blank browser content, leaving Auth redirect review and schema screenshot capture unfinished. Local privilege/fixture checks are recorded separately from authenticated hosted observations.

For submission, the draft PR from `hw-6` into `main` is open. Follow [the remaining submission checklist](docs/assignment-6-submission.md) to capture the two schema screenshots and verify Auth redirects before marking it ready.
