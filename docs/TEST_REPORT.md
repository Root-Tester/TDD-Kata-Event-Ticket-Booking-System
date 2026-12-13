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

The backend test runner reported no cancelled, skipped, or todo tests. Vitest reported all four test files passing. After switching the remote adapter to `@libsql/client`, the backend suite (331 tests), frontend suite (46 tests), frontend lint, and root production build all passed under Node.js 24. Live Production requests to `/api/health` and `/api/events` succeeded after provisioning and connecting the Turso Marketplace database. The database is new and currently has no event records. API checks were made through authenticated Vercel CLI access because deployment protection is enabled; this does not establish whether the URL is public to unauthenticated visitors.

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

Backend tests use Node's built-in test runner, Supertest, and local SQLite fixtures. Frontend tests use Vitest with jsdom and React Testing Library. The suite verifies local behavior; the separate live checks verify that the Vercel API can connect to Turso and return data. Test totals can change as tests are added or removed; rerun the commands above for a fresh report.
