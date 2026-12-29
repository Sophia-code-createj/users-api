# Assignment 6: connect Supabase

The `hw-6` branches contain the Supabase implementation. A real Supabase project must be connected before the live Auth/Data API can be verified. The app deliberately shows a setup page and rejects unauthenticated API requests while configuration is missing.

## Project setup

1. Create or select a Supabase project in your account. Choose a free project if available; no paid resources are required by this app.
2. Apply `supabase/migrations/202612290001_profiles_auth_posts.sql` in its SQL editor or with the Supabase migration tools.
3. Copy its project URL and **publishable** key into the backend's ignored `.env` as `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`.
4. Put the same public values in the frontend's ignored `.env` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Keep `VITE_API_URL=http://127.0.0.1:3001`.
5. In Auth settings, enable email/password sign-in. Set the Site URL to the Vite URL and allow `http://localhost:5173/login` and `http://127.0.0.1:5173/login` as redirect URLs.
6. Restart both development servers. Create an account, confirm the email if required, and sign in.

Do not put service-role/secret keys or PostgreSQL passwords in the frontend. Runtime API requests use the signed-in user's token and the publishable key, so database policies remain active. A service-role key is not needed by this backend.

Supabase provides its own PostgreSQL database. Applying this migration creates the Assignment 5 table structure there, plus the new relationships. Your existing local Assignment 5 database is preserved. If migrating an existing users table inside Supabase, biographies are copied into `user_profiles` without deleting the original column or rows. Import additional existing records only if you want them in the new hosted directory; the API never silently reads a different database as a fallback.

## Required endpoint

`GET /users/profiles` requires `Authorization: Bearer <Supabase access token>` and uses:

```js
supabase.from("users").select(`
  id, auth_user_id, first_name, last_name, major, graduation_year, created_at,
  user_profiles (id, bio, interests, contact_email)
`);
```

`user_profiles.id` is both a primary key and a foreign key to `users.id`, enforcing a one-to-one relationship. The frontend renders the joined biography and interests, and uses the optional contact address for email links.

## Auth and permissions

- The server validates the session with `supabase.auth.getUser(token)`.
- Reading the directory and posts requires authentication.
- An Auth account can create one campus profile and update only that profile.
- Profile writes use a Supabase RPC so the users/profile changes commit together. These are database functions called through Supabase's client, not raw SQL in route handlers.
- Birth date and login email are private columns. Directory queries cannot select them, including direct requests from a browser with the publishable key. The owner-only `get_my_profile` RPC can return those fields to their owner.
- Posts can be created for the signed-in user's profile. Only their author or an administrator can delete them.
- `GET /admin/stats` requires `app_metadata.role = admin`, verified from Supabase Auth. User-editable `user_metadata` does not grant admin rights.
- For a test admin, set the account's **app metadata** through a trusted Supabase admin tool, never by exposing an admin key in the app. Normal signup always creates a non-admin account.
- Row/column privileges and RPC ownership checks enforce the same rules even if someone bypasses the React UI.

## Endpoints

| Method | Path                        | Access                                                            |
| ------ | --------------------------- | ----------------------------------------------------------------- |
| GET    | `/health`                   | Public configuration health; does not claim a live database check |
| GET    | `/users/profiles`, `/users` | Signed-in directory with joined profiles                          |
| GET    | `/users/me`                 | Signed-in user's private profile                                  |
| GET    | `/users/:id`                | Signed-in public profile                                          |
| POST   | `/users`                    | Create own profile                                                |
| PUT    | `/users/:id`                | Update own profile                                                |
| DELETE | `/users/:id`                | Owner or admin; cascades profile and posts                        |
| GET    | `/posts`                    | Signed-in posts with author names                                 |
| POST   | `/posts`                    | Signed-in profile owner                                           |
| DELETE | `/posts/:id`                | Author or admin                                                   |
| GET    | `/admin/stats`              | Admin only                                                        |

Without a connected project, SQL/RLS and HTTP/browser fixture tests can validate implementation details, but real signup, email confirmation, hosted joins and live authorization still need project verification. See the repository README for the latest validation status.
