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

## Live deployment checks — December 29, 2026

- Render service: https://sidequest-users-api.onrender.com ; service ID srv-dcpr45cipgvc73bnkj30.
- Deployment dep-dcpr45kipgvc73bnkjng from ce5abeb showed **Deploy succeeded | Live** in the Render dashboard.
- Free compute, Node 22, hw-7, npm ci --omit=dev, npm start, and /health were configured. Runtime configuration contains only Supabase's URL/publishable key, production settings, and exact frontend origins; no legacy PostgreSQL credentials or service-role key were uploaded.
- GET /health returned 200 with {"status":"ok","service":"supabase","configured":true}.
- Anonymous GET /users/profiles from the Firebase web.app origin returned 401 with the expected allow-origin header.
- OPTIONS /users/profiles from each of https://disc-project-5183a.web.app and https://disc-project-5183a.firebaseapp.com returned 204 and its exact allow-origin header, allowing Authorization and Content-Type.
- The same preflight from https://example.com returned 403 without an allow-origin header.
- Firebase project disc-project-5183a exists. Supabase's Site URL is https://disc-project-5183a.web.app; both exact Firebase /login redirects and local port-5173 /login redirects were saved.
- The frontend's guarded production build passed with the actual Render URL. Its .env.production and .firebaserc remain ignored.

## Firebase Hosting verification

Firebase CLI login and project listing succeeded after restarting the failed OAuth session. Firebase Hosting then reported release complete and Deploy complete for https://disc-project-5183a.web.app . Live checks of /, /saved, /my-profile, /students/5, and /login returned 200 with the exact deployed SPA index; the built JavaScript asset returned 200 with the correct MIME type, matched the local release, and pointed to the actual Render API. Chrome displayed the production guest sign-in form and Sign in/Sign up navigation after the protected home route redirected to login. No application console errors were observed.

## Authenticated production verification

The owner signed into the published Firebase site with the existing Supabase account. The following checks used the actual production services, without Auth/API fixtures or copied browser tokens:

- The member navigation displayed My profile and Sign out. The directory loaded all five existing profiles and their joined biographies.
- Searching Maya produced one result. A full page reload preserved the session and search URL, and Maya's detail page loaded her stored major, class year, and bio.
- Saving Maya changed the Saved count from zero to one. Saved displayed Maya, and reloading the nested /saved route preserved both the login and bookmark.
- Chrome's Network panel showed fetch responses of 200 OK for https://sidequest-users-api.onrender.com/users/profiles and /users/me, with successful 204 preflights. No bearer tokens were copied, logged, or added to source control.
- My profile loaded the existing owned SideQuest Demo profile and editable form. Campus plans loaded the existing demonstration post with its author link.
- The temporary bookmark was removed after the persistence check, restoring the original zero saved people. Existing profile/post data was preserved; creation, edits, and deletion were not repeated in this final pass.
- Sign-out returned to /login?next=%2Fsaved, removed private content, and restored Sign in/Sign up navigation.
- Direct navigation to /my-profile after sign-out redirected to /login?next=%2Fmy-profile and displayed the guest login form. The browser was left signed out after verification.

Assignment 7's core implementation, Firebase/Render deployment, and authenticated production checks are complete. Render's Free instance can sleep after inactivity and delay initial requests; users can retry if a request times out. The live checks complement the automated suites rather than replacing them.
