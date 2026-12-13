# Test Report

**Project:** TDD Kata: Event Ticket Booking System (EventSphere)  
**Run date:** 2026-12-13  
**Result:** Passed

## Summary

| Suite/check | Command | Result |
| --- | --- | ---: |
| Backend tests | `cd backend; npm.cmd test` | **331 passed, 0 failed** across 10 suites |
| Frontend tests | `cd frontend; npm.cmd test` | **46 passed, 0 failed** across 4 test files |
| Frontend lint | `npm.cmd run lint` from repository root | Passed |
| Frontend production build | `npm.cmd run build` from repository root | Passed; Vite output created under `public/` |
| Vercel production deployment | Commit `abc22d5` (`feat: connect Turso with libsql client`) | Ready on Node.js 24.x |
| Vercel frontend routes/assets | `/`, `/dashboard`, JavaScript and CSS assets | **200** on production |
| Vercel API health check | `GET /api/health` | **200**, API running |
| Vercel API data check | `GET /api/events` | **200**, `{"success":true,"events":[]}` from the newly provisioned database |
| Vercel app-session endpoint without a cookie | `POST /api/auth/refresh` | **401**, expected application JSON; no Vercel SSO redirect |

The backend test runner reported no cancelled, skipped, or todo tests. Vitest reported all four test files passing. After switching the remote adapter to `@libsql/client`, the backend suite (331 tests), frontend suite (46 tests), frontend lint, and root production build all passed under Node.js 24. Live Production requests to `/api/health` and `/api/events` succeeded after provisioning and connecting the Turso Marketplace database. The database is new and currently has no event records. Vercel SSO Deployment Protection was disabled so visitors can reach the public app without a Vercel account; direct HTTP checks verified the API is no longer intercepted by Vercel SSO. EventSphere's own login, refresh-cookie, JWT, and role controls remain enabled.

## Coverage areas represented

The suites include API integration and unit coverage for authentication and refresh-session lifecycle, role permissions, event creation and ownership, event poster contact data, booking quantity/inventory behavior, reporting/moderation, and platform analytics. Frontend tests cover account/session flows, event browsing and cards, and role-specific event-management controls.

## Reproduce locally

Install dependencies using the [root README](../README.md#run-the-project-locally), then run:

```powershell
cd backend
npm.cmd test

cd ../frontend
npm.cmd test
npm.cmd run lint
npm.cmd run build
```

Backend tests use Node's built-in test runner, Supertest, and local SQLite fixtures. Frontend tests use Vitest with jsdom and React Testing Library. The suite verifies local behavior; the separate live checks verify that the Vercel API can connect to Turso and return data. The no-cookie refresh check is expected to return 401; after signing in, the browser's HttpOnly `refresh_token` cookie is used to restore the session on reload. Test totals can change as tests are added or removed; rerun the commands above for a fresh report.
