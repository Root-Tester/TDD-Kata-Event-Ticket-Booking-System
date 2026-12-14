# Technical Reference

## Architecture and local development

- `frontend/`: React application built with Vite and Tailwind CSS. Route selection is handled by the existing app shell. API calls use the shared request/auth context.
- `backend/src/app.js`: Express app, JSON request parsing, allowed-origin CORS handling, and API router mounting.
- `backend/src/modules/`: authentication, event, booking, and platform routes/services.
- `backend/src/database/`: SQLite for tests and local fallback, plus an `@libsql/client` connection to Turso whenever both Turso variables are set (including local development), remote schema initialization, and seed scripts.
- Root `app.js`, `vercel.json`, and the Vite output configuration provide a single-origin Vercel deployment: Express serves the SPA entry page, `/api/*` loads the backend, and `public/` holds the frontend bundle and is included for deep-link fallback.
- `backend/src/middleware/auth.middleware.js`: token authentication and current-database-role permission checks.

The frontend dev server runs on Vite's default `http://localhost:5173` and proxies `/api` to the backend at `http://localhost:4000`. Backend environment variables and the separate-terminal startup steps are documented in the root [README](../README.md). Backend tests use Node's built-in test runner and Supertest; frontend tests use Vitest and React Testing Library.

## HTTP API map

All paths below are prefixed with `/api`.

### Authentication and profiles (`/auth`)

| Method and path | Purpose | Access |
| --- | --- | --- |
| `POST /auth/register` | Register a public role account | Public; Customer, Organiser, Admin only |
| `POST /auth/login` | Sign in and issue access token plus refresh cookie | Public, rate-limited |
| `POST /auth/refresh` | Rotate refresh session and issue a new access token | Refresh cookie; same-origin protected |
| `POST /auth/logout` | Revoke refresh session and clear cookie | Refresh cookie; same-origin protected |
| `GET /auth/me` | Read current account | Authenticated |
| `PUT /auth/me` | Update personal and role-specific profile data | Authenticated |
| `PUT /auth/password` | Change password with current-password validation | Authenticated |

### Events (`/events`)

| Method and path | Purpose | Access |
| --- | --- | --- |
| `GET /events/` | List published upcoming events; privileged list behavior depends on role | Public or authenticated |
| `GET /events/search` | Search/filter upcoming events | Public |
| `GET /events/:id` | Read event details | Public or authenticated |
| `POST /events/` | Create event | Organiser or Platform Admin |
| `PUT /events/:id` | Edit event | Owning event poster only |
| `DELETE /events/:id` | Delete an event without booking history | Owning organiser or Platform Admin (subject to route authorization) |
| `PUT /events/:id/publish` | Publish/unpublish owned event | Organiser owner |
| `POST /events/:id/add-seats` | Increase event inventory | Owning event poster only |
| `GET /events/organiser/me` | List current organiser's events | Organiser |
| `GET /events/:id/bookings` | View event booking list | Organiser owner or Platform Admin |
| `POST /events/:id/book` | Book a positive ticket quantity | Customer |
| `POST /events/:id/report` | Report an event | Authenticated |

Event create/update payloads use `ticket_price` as integer paise. `image_url` and `description` are optional. The API accepts only the built-in image paths or bounded PNG/JPEG/WebP data URLs. Description length is limited to 5,000 characters.

Event reads join the event's `organiser_id` with the user profile to include poster display name and available contact fields. Event creation assigns the authenticated account as the organiser; clients do not choose the owner. The UI hides edit/add-seat actions on events owned by another user, and the API independently enforces ownership.

### Bookings (`/bookings`)

| Method and path | Purpose | Access |
| --- | --- | --- |
| `GET /bookings/me` | Read current customer's booking history | Customer |
| `POST /bookings/:id/cancel` | Cancel eligible own booking and restore inventory | Booking owner |

### Platform (`/platform`)

| Method and path | Purpose | Access |
| --- | --- | --- |
| `GET /platform/ops/users` | Read basic account activity | Admin or Platform Admin |
| `GET /platform/ops/reports` | Read open event reports | Admin or Platform Admin |
| `PUT /platform/ops/reports/:id` | Resolve a report | Platform Admin |
| `PUT /platform/ops/events/:id/status` | Suspend/republish an event | Platform Admin |
| `GET /platform/users` | Read user administration details | Platform Admin |
| `PUT /platform/users/:id/role` | Change account role | Platform Admin |
| `GET /platform/events` | Read all platform events | Platform Admin |
| `GET /platform/bookings` | Read platform booking activity | Platform Admin |
| `GET /platform/analytics` | Read platform counts and ticket totals | Platform Admin |
| `GET /platform/audit` | Read recent audit records | Platform Admin |

## Persistent data

Automated tests use SQLite fixtures. For normal local execution, the backend uses a SQLite file under `backend/.data/` unless both Turso variables are present; when present, local execution connects to Turso through `@libsql/client`. Vercel injects `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` for connected environments because its function filesystem is not persistent storage. Remote schema creation is idempotent and runs during API initialization. Core tables include:

- `users`: credentials (bcrypt hash), role, contact/profile fields, and organiser/admin-specific profile fields.
- `events`: event code, owner, title, venue, category, ISO date-time, ticket price in paise, inventory, moderation status, image URL/data URL, and optional description.
- `bookings`: customer/event reference, quantity, unit-price snapshot in paise, total price in paise, status, and booking time.
- `refresh_tokens`: hashed refresh token, token family, expiry, use, and revocation timestamps.
- `event_reports` and `audit_logs`: submitted reports and platform moderation history.

The local SQLite schema uses additive `ALTER TABLE` operations for event ownership, moderation status, artwork, and descriptions. Turso initialization creates the current schema with `CREATE TABLE IF NOT EXISTS`; it does not import local SQLite data or migrate older Turso schema versions. Run data/schema migrations deliberately before replacing an existing production database. The demo seeder refuses to write to a remote database.

## Session behavior

The frontend keeps the short-lived access JWT in React memory. The server sets an HttpOnly, SameSite=Lax refresh cookie scoped to `/api/auth`; only the token hash is persisted. Refresh rotates token records and detects replay of previously used tokens. Logout revokes the session. The API reloads the user's current role from the configured database rather than trusting a role claim in an old JWT.

## Test inventory and latest result

- Backend: Node's built-in test runner with Supertest integration tests and SQLite fixtures.
- Frontend: Vitest with React Testing Library.
- Frontend static checks: ESLint.
- Production frontend bundle: Vite build.

Latest recorded verification: 332 backend tests passed, 49 frontend tests passed, frontend lint and production build passed under Node.js 24. Production deployment `81ea963` is Ready. Vercel SSO protection is disabled; EventSphere uses its own authentication. Live checks return HTTP 200 from `/api/health` and `/api/events`; the currently connected Turso database contains one event. See [TEST_REPORT.md](TEST_REPORT.md) for run details and limits.
