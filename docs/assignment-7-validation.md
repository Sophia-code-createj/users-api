# Assignment 7 validation

## Completed locally

- Backend split into config, controllers, middleware, and routers, with src/index.js as the entry point. Existing users/profiles/posts/admin routes retain their behavior and authorization checks.
- 12 API/deployment checks passed: the existing 8 SDK/HTTP checks plus production port/host configuration, clear configuration failures, exact-origin CORS/preflight behavior, and actual production entry-point startup.
- 7 real local PostgreSQL migration/permission checks passed after moving the retained legacy connection module. They use a temporary database and preserve the Assignment 5 database.
- 10 frontend browser checks passed with context-owned login/signup, guest/member navigation, protected routes, saved people, profile/post controls, and sign-out. The guest navigation additionally passed at 390px viewport width.
- 3 frontend production-configuration checks passed, including the real CLI's refusal to build a localhost release.
- Frontend lint and normal production compilation passed.
- Firebase Hosting's actual local emulator passed the home page, three nested React routes, and the built JavaScript asset response. It used demo-sidequest on port 5008 and created no cloud resources.
- The refactored local server starts from src/index.js and /health returns 200/configured:true.

The total is 32 automated checks plus five Hosting emulator HTTP checks. They include explicitly isolated Auth/API fixtures and local database tests; they are not evidence of a Firebase/Render deployment.

## Deployment prepared

- render.yaml uses the Free plan, hw-7 branch, npm ci --omit=dev, npm start, and /health. Required runtime values are supplied through Render environment variables.
- Production reads PORT and binds 0.0.0.0. CORS uses the exact configured HTTPS Firebase origins.
- firebase.json publishes dist and rewrites nested React routes to index.html.
- .env.production.example documents the public frontend settings and server-only configuration. Actual .env files remain ignored.
- A guarded frontend deployment command validates the live API URL before building/publishing.

## Blocked on account access

The user confirmed they do not yet have Firebase or Render accounts. Firebase CLI 16.0.1 is installed in the local npm tool cache; projects:list returns "Failed to authenticate, have you run firebase login?". The Render connection has not been confirmed. The Render connection was offered so service creation can continue after signup.

No Firebase project ID, Render service URL, successful cloud build log, or live cross-origin application check is claimed. The remaining provider/account steps and final live checks are documented in the frontend's docs/assignment-7-deployment.md.
