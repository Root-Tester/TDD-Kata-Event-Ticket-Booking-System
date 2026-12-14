# Implementation Notes

This log consolidates the requested changes and verification recorded during the EventSphere MVP completion. It is a summary of the conversation and repository state, not a server or deployment log.

## Existing repository history reviewed

The existing Git history already contained work for event update/delete/inventory APIs, persistent and transactional bookings, booking history/cancellation, a responsive landing page, customer registration/login, and multi-role application updates. Changes in this completion extended those modules rather than replacing the app architecture.

## Product decisions captured

- Public roles are Customer, Organiser, and operational Admin. Platform Admin is seeded only.
- Operational Admin is view-only for moderation and event/event inventory changes. Platform Admin owns moderation and platform-wide write controls.
- Event ownership comes from the authenticated user. An organiser can manage only events owned by that organiser.
- Ticket price means a price per ticket. The UI takes rupees, the API/database persist integer paise, and booking total is unit price multiplied by quantity.
- Event category choices are predefined and shared between create and browse screens. `Other` is a final category value and does not prompt for another category string.
- Event descriptions are optional. Artwork may use a supplied local template or a bounded upload.
- Appearance preferences are Light, Dark, or System and are stored per browser.
- No email verification, OTP/SMS, email password reset, payments, payment simulation, refunds, or KYC were introduced.
- Existing local SQLite data remains in place; local schema extensions are additive. Turso uses its own initialized schema and does not automatically import local data.
- Local backend development now uses the Vercel Production Turso credentials from the ignored `backend/.env`; backend test runs continue to use SQLite fixtures. The demo seeder refuses to write to a remote database.
- Fixed stale HTML caching, redirected deployment-specific page visits to the production host, constrained unbroken event descriptions on mobile, and returned customers to the event after login. A browser trace before this release showed a rejected refresh and no booking request, so booking requires a fresh customer login.

## Work completed from user feedback

1. Registration terms and password confirmation placement/validation were improved.
2. Event dates use date and time controls rather than an automatically populated combined date input.
3. Event browsing and details received stronger visual hierarchy, category artwork, search filters, and responsive event cards.
4. Organiser creation/edit forms gained category selection, optional artwork templates/upload, ticket-price unit clarity, and optional public event description.
5. Customer event details show price per ticket and a quantity-based booking total.
6. Settings gained saved Light, Dark, and System appearance modes.
7. Operational Admin moderation write controls were restricted to Platform Admin at both the API and UI.
8. Additive database columns and API persistence were added for event artwork and descriptions.
9. Event reads include the event poster's available name and contact details. Creation associates the authenticated user with the event, and event-edit/add-seat API actions enforce poster ownership; the UI also hides those actions for other users' events.
10. Updated project documentation with a consolidated local setup guide, project overview, technical reference, frontend guide, and test report.
11. Added Vercel deployment support: root Express entry point, workspace install/build commands, frontend output under `public/`, and Turso/libSQL persistence while retaining SQLite locally.
12. Expanded Vercel instructions to cover Git integration, Turso Marketplace provisioning, production and preview environment variables, JWT secret generation, Platform Admin seeding, and health-check verification. Screenshot images in the root README are centered.
13. Provisioned the Vercel Marketplace Turso resource `eventsphere-db` and connected it to the `eventsphere` Production environment. Vercel now injects the required Turso URL and auth token.
14. Diagnosed a Turso HTTP 404 on event queries and changed the remote adapter from `@tursodatabase/serverless/compat` to the Marketplace documented `@libsql/client`. Local development and tests continue to use `better-sqlite3`.
15. Disabled Vercel SSO Deployment Protection on the public `eventsphere` project after confirming it redirected direct API requests to the Vercel SSO page. This keeps Vercel access separate from EventSphere authentication and allows the app's refresh-cookie flow to reach the backend.

## Verification snapshot

Latest full verification recorded after the implementation changes:

- Backend: 332 tests passed, 0 failed.
- Frontend: 49 tests passed, 0 failed (5 files).
- Frontend ESLint: passed.
- Frontend Vite production build: passed.
- Root workspace build and Vercel Express entry syntax checks: passed.
- Node.js runtime aligned to 24.x for local setup, GitHub Actions, and Vercel; root Express dependency is declared so the deployed entry point can resolve it.
- Current release commit `81ea963` (`feat: fix mobile event booking and production sessions`) is deployed to Vercel Production on Node.js 24.x.
- Frontend lint and root production build passed. A separate Vercel entry test verified deployment-host redirects preserve the path.
- Live Production API checks return HTTP 200 for `/api/health` and `/api/events`; the database currently contains one event. Local Turso credentials were verified with read-only queries, and no SQLite data was copied.
- After disabling Vercel SSO protection, an unauthenticated direct `/api/health` request returns HTTP 200 and `/api/auth/refresh` returns the expected application HTTP 401 JSON when no EventSphere refresh cookie is present, rather than redirecting to Vercel SSO. The reported browser trace returned 401 from refresh and contained no booking POST; it did not verify a production booking with an authenticated customer.

Tests include refresh-token session lifecycle/security, role boundaries, event ownership, booking inventory/quantity totals, event artwork validation/persistence, category selection behavior, and appearance preference persistence.

## Release handling

Detailed current results are in [TEST_REPORT.md](TEST_REPORT.md). Local installation and startup instructions are in the root [README](../README.md). Local SQLite files were not reset or imported into Turso.
