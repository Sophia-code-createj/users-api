# SideQuest Users API — Assignment 5

A Node/Express REST API backed by a real PostgreSQL database. The React frontend lives in [sidequest](https://github.com/Sophia-code-createj/sidequest/tree/hw-5).

All API code lives on `hw-5`. The `main` branch has an empty initial commit and no code files, as required by the assignment.

## Start the API

Prerequisites: Node.js 22 or newer and Docker Desktop running.

```sh
npm ci
npm run setup:env
npm run db:up
npm run db:init
npm run db:seed
npm run dev
```

The setup script creates an ignored `.env` with a random local database password. Existing credentials are preserved on subsequent runs. The schema and seed commands can also be repeated: existing profiles are not replaced.

- API: http://127.0.0.1:3001/users
- Database health: http://127.0.0.1:3001/health
- PostgreSQL: `127.0.0.1:5432`, database `sidequest`

`npm run db:down` stops PostgreSQL while preserving its Docker volume. Start it again with `npm run db:up`. `npm start` runs the server without watch mode.

If you already have PostgreSQL, configure the five `PG*` fields in `.env` and run the schema/seed commands without Docker. The Node process reads credentials through `process.env` using `dotenv`.

## Database

`sql/schema.sql` creates the required `users` table:

| Column                     | Type / behavior                                      |
| -------------------------- | ---------------------------------------------------- |
| `id`                       | `SERIAL PRIMARY KEY`                                 |
| `first_name`, `last_name`  | Required text, up to 80 characters                   |
| `email`                    | Required, lowercase and unique, up to 254 characters |
| `bio`                      | Optional introduction, up to 500 characters          |
| `major`                    | Optional major, up to 120 characters                 |
| `graduation_year`          | Optional integer from 1900 through 2100              |
| `created_at`, `updated_at` | Timestamps                                           |

The seed command adds four fictional profiles with `example.com` emails. They live in your own PostgreSQL instance, independently from the workshop's shared API.

## Endpoints

| Method | Path         | Success                               |
| ------ | ------------ | ------------------------------------- |
| GET    | `/health`    | 200; verifies the database connection |
| GET    | `/users`     | 200; full user array ordered by ID    |
| GET    | `/users/:id` | 200; one user                         |
| POST   | `/users`     | 201; created user and Location header |
| PUT    | `/users/:id` | 200; updated user                     |
| DELETE | `/users/:id` | 204; no response body                 |

POST and PUT accept JSON:

```json
{
  "first_name": "Alex",
  "last_name": "Morgan",
  "email": "alex@example.com",
  "bio": "Looking for a study buddy.",
  "major": "Computer Science",
  "graduation_year": 2029
}
```

PUT replaces editable profile fields; omitted optional fields become empty text/null. Invalid input returns 400, missing users return 404, and duplicate emails return 409. Errors are JSON objects with an `error` message. SQL queries use `$1` parameters, so user text never becomes executable SQL.

## Connect the frontend

In the React repository, create `.env` from `.env.example`:

```dotenv
VITE_API_URL=http://127.0.0.1:3001
```

The frontend uses `import.meta.env.VITE_API_URL`, and the API uses `process.env.PGPASSWORD` and the other database fields. **Never put database passwords or private API keys in a `VITE_` variable:** Vite exposes those values in browser code. Both repositories ignore `.env` and commit only placeholder `.env.example` files.

The API listens only on loopback by default. CORS allows the Vite localhost origins configured in `CLIENT_ORIGINS`. This is the local CRUD assignment: authentication/authorization and public deployment are future work. The frontend's remembered profile ID is a convenience, not proof of ownership.

## Verify

```sh
curl http://127.0.0.1:3001/health
curl http://127.0.0.1:3001/users
npm test
```

Tests exercise the real Express app and PostgreSQL: create/read/update/delete, uniqueness, input validation, SQL-like text, missing rows, and CORS. Each run creates a randomly named temporary schema and removes only that schema afterward. Your directory's `public.users` records are preserved.

Verified locally: all 8 Node test checks passed against PostgreSQL. The connected React app also passed a real browser create → refresh → update → delete round-trip; its temporary profile was removed afterward. `/health` reports a connected database, and `/users` contains the four sample profiles.

## Files to read

- `src/server.js`: environment, startup, and graceful shutdown.
- `src/app.js`: Express endpoints, CORS, and error responses.
- `src/db.js`: PostgreSQL connection pool from `process.env`.
- `src/validation.js`: request validation.
- `sql/schema.sql`: table definition.
- `scripts/`: environment setup, schema initialization, and sample data.
- `test/api.test.js`: real database integration tests.
