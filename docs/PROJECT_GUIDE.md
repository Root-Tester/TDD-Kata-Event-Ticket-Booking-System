# EventSphere Project Guide

## What the project does

EventSphere is a web application for publishing local events and booking tickets. Visitors can discover upcoming events, search by event details, and read event information. Customers can create accounts, book a quantity of tickets, track their bookings, and cancel eligible bookings before an event begins. Organisers publish events, maintain their event inventory, and see bookings for their own events. Event pages and cards identify the person who posted the event and show the poster's public contact details.

The application is a learning-oriented full-stack project named **TDD Kata: Event Ticket Booking System**. The visible product name is **EventSphere**. The React application is the browser UI; an Express API enforces authentication, validation, permissions, bookings, and persistence. Vercel uses Turso/libSQL. Local development uses Turso when both Turso environment variables are set, or SQLite otherwise; automated tests always use isolated SQLite fixtures.

## Roles and permissions

| Role | How the account is created | Capabilities |
| --- | --- | --- |
| Customer | Public registration | Browse/search events, view details, book tickets, read and cancel eligible own bookings, manage profile/password. |
| Organiser | Public registration | Create and manage own events, publish/unpublish, add seats, review bookings for owned events, manage profile/password. |
| Admin (operational) | Public registration | View operational activity and reported events; manage own profile/password. This role is read-only for event moderation and platform booking/inventory changes. |
| Platform Admin | Seeded from backend environment | Platform account and role administration, event moderation, platform booking view, analytics, audit history, and platform-wide controls. |

Event ownership is assigned by the API from the authenticated user. An organiser may only edit, delete, publish, increase inventory for, or inspect bookings on events they own. Platform Admin can moderate platform events; the event-edit and add-seat endpoints also enforce poster ownership. Event cards expose the poster's name, organisation, email, and phone where available.

## Customer journey

1. Register as a customer, accept the terms, and confirm the password.
2. Sign in and browse or search upcoming events by name, venue, or category.
3. Open an event to see its schedule, venue, description, artwork, seat availability, price per ticket, and poster contact information.
4. Select a positive ticket quantity and book. The app calculates the total using the per-ticket price.
5. Review upcoming and past/cancelled bookings in the dashboard. Cancel an eligible confirmed booking before the event starts.
6. Update profile details or change the password after confirming the current password.

The app does not send email verification, OTP/SMS, or password-reset emails.

## Organiser workflow

Organisers register publicly, then create events with a name, venue, category, date/time, price per ticket, inventory, and optional description/artwork. The event owner comes from the signed-in identity. Organisers can edit only their own events, publish/unpublish them, add seats, and inspect their event bookings. The event list and details display poster contact information.

Ticket prices are entered in Indian rupees and stored as integer paise. For example, ₹125.50 is stored as `12550` paise. The app currently supports one general admission price per event, without named tiers or seat maps. Optional uploaded artwork is restricted to PNG/JPEG/WebP and a bounded size; built-in artwork is included with the frontend.

## Administration

Operational Admin can view activity/report queues but has no moderation write controls. Platform Admin is provisioned from `ADMIN_*` configuration and can access platform administration features. Public registration never creates a Platform Admin.

## Local setup and checks

Follow the root [README](../README.md) for prerequisites, environment configuration, seeding, starting backend and frontend in separate terminals, and test/lint/build commands. It also documents setting up Turso and connecting the GitHub repository to Vercel for preview and automatic production deployments. The [test report](TEST_REPORT.md) records the latest test suite results. The [technical reference](TECHNICAL_REFERENCE.md) explains the system boundaries and API routes.

## Product limitations

- No payment processing, payment simulator, refunds, KYC, or seat maps.
- No email verification, OTP/SMS, or email-based password recovery.
- One general ticket price per event.
- Event uploads are stored as bounded data URLs in the configured database; large media storage is not implemented.
- Production uses the Turso database provisioned through Vercel Marketplace. Vercel injects its URL and auth token into the connected environment; local SQLite data is not copied to production. Local development can use the same Turso database by configuring both values in `backend/.env`. This shares remote data with production, so the local demo seeder refuses to write to Turso. The API initializes the schema automatically.
