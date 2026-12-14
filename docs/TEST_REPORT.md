# Test Report

**Project:** TDD Kata: Event Ticket Booking System (EventSphere)
**Run date:** 2026-12-14
**Result:** Passed

## Summary

| Suite/check | Command | Result |
| --- | --- | ---: |
| Backend tests | `cd backend; npm.cmd test` | **332 passed, 0 failed** |
| Frontend tests | `cd frontend; npm.cmd test` | **49 passed, 0 failed** across 5 test files |
| Frontend lint | `npm.cmd run lint` from repository root | Passed |
| Frontend production build | `npm.cmd run build` from repository root | Passed; Vite output created under `public/` |
| Vercel production deployment | Commit `81ea963` (`feat: fix mobile event booking and production sessions`) | Ready on Node.js 24.x |
| Vercel frontend routes/assets | `/`, `/dashboard`, JavaScript and CSS assets | **200** on production |
| Vercel API health check | `GET /api/health` | **200**, API running |
| Vercel API data check | `GET /api/events` | **200**, one event returned from Turso |
| Local Turso connection | Read-only table counts using `backend/.env` | **Passed**; local backend selected Turso and read users, events, bookings, and refresh-token tables |
| Vercel app-session endpoint without a cookie | `POST /api/auth/refresh` | **401**, expected application JSON; no Vercel SSO redirect |

The backend suite reported 332 passing tests and no failures; the frontend suite reported 49 passing tests. Frontend lint and the root production build passed under Node.js 24. The Vercel build for commit `81ea963` completed and the deployment is Ready. Live `/api/health` and `/api/events` requests succeeded. Local development is now configured with the same Turso Production database using ignored `backend/.env`; a read-only query confirmed the connection. Backend tests continue to force SQLite fixtures. A recent browser trace showed `POST /api/auth/refresh` returning 401 and did not include a booking POST, so it did not test a successful authenticated booking. The app requires a valid customer login before it sends a booking request.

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

Backend tests use Node's built-in test runner, Supertest, and isolated SQLite fixtures. Frontend tests use Vitest with jsdom and React Testing Library. The no-cookie refresh check is expected to return 401. For a booking smoke test in production, sign in on the canonical production host as a customer, then verify `POST /api/auth/refresh` succeeds after reload and `POST /api/events/:id/book` returns 201. Do not share cookies or access tokens in screenshots. Test totals can change as tests are added or removed; rerun the commands above for a fresh report.
