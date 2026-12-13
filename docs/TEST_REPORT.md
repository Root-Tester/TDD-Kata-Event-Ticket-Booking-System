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
| Vercel production build | Deployment for commit `9a7f051` | Ready on Node.js 24.x |
| Vercel runtime health check | `GET /api/health` | **500**; Vercel project has no environment variables configured |

The backend test runner reported no cancelled, skipped, or todo tests. Vitest reported all four test files passing. Backend and frontend tests, lint, and the production build were run from the repository root using the workspace scripts under Node.js 24. JavaScript syntax checks also passed for backend source files and the Vercel Express entry point. The Vercel build succeeds, but the API cannot start until server-side environment variables are added in Vercel Project Settings; no `.env` file belongs in the repository.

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

Backend uses Node's built-in test runner with Supertest and SQLite test fixtures. Frontend uses Vitest with jsdom and React Testing Library. This run verifies local SQLite behavior and the frontend bundle; it does not verify live Turso operations. Test totals can change as tests are added or removed; rerun the commands above for a fresh report.
