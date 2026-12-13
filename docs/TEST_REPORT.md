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
| Live Vercel/Turso deployment | Not run | Requires a configured Vercel project and Turso credentials |

The backend test runner reported no cancelled, skipped, or todo tests. Vitest reported all four test files passing. Backend and frontend tests, lint, and the production build were run from the repository root using the workspace scripts. JavaScript syntax checks also passed for backend source files and the Vercel Express entry point.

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

Backend uses Node's built-in test runner with Supertest and SQLite test fixtures. Frontend uses Vitest with jsdom and React Testing Library. This run verifies local SQLite behavior and the frontend bundle; it does not test a live Turso database, Vercel routing at runtime, or a deployed environment. Test totals can change as tests are added or removed; rerun the commands above for a fresh report.
