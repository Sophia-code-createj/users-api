# SideQuest API — Assignments 5–7

Express and Supabase API with separate configuration, controllers, middleware, and routers.

## Submission links

- **Combined backend source:** [public main branch](https://github.com/Sophia-code-createj/users-api/tree/main).
- **Deployed Assignment 7 website:** [SideQuest on Firebase Hosting](https://disc-project-5183a.web.app/).
- **Deployed API health:** [Render health endpoint](https://sidequest-users-api.onrender.com/health).

The submission history combines Assignment 5 → Assignment 6 → Assignment 7 in their original order. The `hw-5`, `hw-6` and `hw-7` branches preserve their assignment checkpoints. Frontend source is in the separate [sidequest repository](https://github.com/Sophia-code-createj/sidequest/tree/main), so frontend and backend files are already separated.

The Firebase site now combines the latest SideQuest Figma interface with the complete Assignment 7 application: Supabase login, protected routes, real profiles and author-linked campus posts. The frontend's public `main` branch includes that combined release. This interface update keeps the existing Render API and database authorization unchanged. See the [frontend release record](https://github.com/Sophia-code-createj/sidequest/blob/main/docs/figma-interface-release.md).

**Status: deployed on Render's Free plan at [sidequest-users-api.onrender.com](https://sidequest-users-api.onrender.com/health).** The live health check, protected-route rejection, and exact Firebase CORS preflight passed again during submission preparation. Assignment 7's checkpoint remains on `hw-7`; submit the combined `main` branch linked above. Earlier assignment branches and the original local PostgreSQL database are preserved.

## Structure

```text
src/
  config/          # Supabase, environment configuration, legacy local PostgreSQL
  controllers/     # users, posts, and admin query logic
  middleware/      # verified Auth, admin checks, validation, CORS, errors
  routers/         # /users, /posts, /admin paths
  app.js           # Express assembly; imported independently in tests
  index.js         # server startup and graceful shutdown
```

The API paths and database permissions from Assignment 6 remain in place. Controllers use the current user's verified Supabase client; a service-role key is not used.

## Local development

```sh
npm ci
npm run dev
```

The ignored local .env already contains the existing project URL and publishable key. Local development defaults to 127.0.0.1:3001 and allows localhost/127.0.0.1 on frontend port 5173.

```sh
npm test
npm run test:db
```

The API/SDK checks cover the original routes after extraction. Deployment tests exercise the actual production entry point, supplied PORT, host binding, missing configuration failures, exact Firebase CORS preflights, and rejection of a different origin. SQL tests use a temporary local database and leave the original data intact.

The combined submission also includes the expanded HTTP contract and validation fixtures from the project verification work. `npm test` completed with 70 passing tests and no failures. These local fixtures do not prove hosted database policies. The local SQL suite was not rerun for this submission because Docker Desktop was paused; its loopback guard prevents it from targeting a hosted database. No production data was written during these checks.

The submission recheck returned 200 from the Firebase website, 200 with `configured:true` from Render `/health`, 401 from anonymous `/users/profiles`, and 204 from the exact Firebase CORS preflight. The first backend check returned a transient 502 before the successful retry, so allow time for the free service to wake up. These read-only checks do not replace the earlier authenticated verification record below.

## Render deployment

The root render.yaml selects a free Node service, branch hw-7, build command `npm ci --omit=dev`, start command `npm start`, and health check /health. It uses Node 22. The deployed service uses the same settings and commit ce5abeb. It was created from the public repository in Render; future code releases can be initiated from its dashboard.

Render supplies PORT. Production binds to 0.0.0.0 regardless of a local HOST setting. Exact HTTPS CLIENT_ORIGINS and Supabase configuration are required at startup; incomplete production configuration exits with a clear error. [Render port binding documentation](https://render.com/docs/web-services#port-binding).

Set these values in Render, using the actual Firebase project ID:

| Variable                 | Value                                                                         |
| ------------------------ | ----------------------------------------------------------------------------- |
| NODE_ENV                 | production                                                                    |
| SUPABASE_URL             | Existing Supabase project URL                                                 |
| SUPABASE_PUBLISHABLE_KEY | Existing publishable key                                                      |
| CLIENT_ORIGINS           | https://disc-project-5183a.web.app,https://disc-project-5183a.firebaseapp.com |

Do not copy the legacy PG credentials into Render: runtime queries use Supabase, while those local variables are only for the retained Assignment 5 scripts/tests. Keep passwords, access tokens, and .env files out of GitHub.

The frontend [deployment checklist](https://github.com/Sophia-code-createj/sidequest/blob/hw-7/docs/assignment-7-deployment.md) covers both providers, environment setup, Supabase redirects, and live validation.

## Verification limits

Assignment 6's real sign-in, joined profiles, profile create/edit, and author-linked post were verified before this refactor; see [that record](docs/assignment-6-validation.md). The refactored routes pass local regression checks. Render deployment succeeded on December 29, 2026. Health returned 200/configured:true; anonymous profiles returned 401; both Firebase origins passed CORS preflight with 204; a different origin was rejected with 403. A health response does not prove a live database query.

The [Firebase frontend](https://disc-project-5183a.web.app) is also published. Its SPA routes and deployed JavaScript passed live HTTP checks. After the owner signed in, Chrome confirmed 200 responses from the real Render /users/profiles and /users/me endpoints. The directory displayed five joined profiles; individual and owned profiles, author-linked posts, saved people, session restoration, sign-out, and protected-route redirection passed live UI checks. See [the final validation record](docs/assignment-7-validation.md).

Assignment 7's core requirements are complete. Render's Free instance can sleep after inactivity, so an initial request may be delayed and require retry.
