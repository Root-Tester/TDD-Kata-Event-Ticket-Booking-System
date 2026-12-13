# TDD Kata: Event Ticket Booking System

This repository contains **EventSphere**, a full-stack event discovery and ticket booking application. Customers browse events and book tickets, organisers publish and manage their own events, operational admins review activity, and a seeded platform admin manages platform-wide moderation and administration.

## Project documentation

- [Project guide](docs/PROJECT_GUIDE.md): product overview, roles, features, and workflows.
- [Technical reference](docs/TECHNICAL_REFERENCE.md): architecture, API, persistence, and security.
- [Test report](docs/TEST_REPORT.md): latest recorded suite results, test scope, and commands.
- [Implementation notes](docs/IMPLEMENTATION_LOG.md): project decisions and implementation history.
- [Frontend guide](frontend/README.md): frontend setup and scripts.

## Technology

- Frontend: React 19, Vite, Tailwind CSS 4, Vitest, React Testing Library.
- Backend: Node.js ES modules, Express 5, better-sqlite3, Zod, bcryptjs, jsonwebtoken.
- Database: SQLite stored under `backend/.data/`.

## My AI Usage

I used AI tools as development assistants while building and refining this project. The prompt history for this work is kept in the [`prompts/`](prompts/) folder.

- **GitHub Copilot** helped implement backend API and service work, and supported a test-driven workflow by drafting and refining unit and integration tests. The archived prompts cover registration, event management, bookings, and related validations.
- **Google Gemini through Antigravity CLI** was used in red/green TDD iterations, including customer login, refresh-token sessions, and later full-stack integration, seeded-admin setup, and UI improvements. The Antigravity transcripts are in [`prompts/antigravity_Cli/`](prompts/antigravity_Cli/).
- **OpenAI Codex (ChatGPT)** helped complete and review application changes, investigate failing tests, update event poster contact and ownership behavior, and improve the project documentation. Its project prompt is in [`prompts/codex/`](prompts/codex/).
- **Claude** is represented by two shared-conversation links in [`prompts/claude/`](prompts/claude/claude_ai_chat_history_link.txt). The linked transcripts are not included in this repository, so I have not attributed specific implementation tasks to those sessions.

### Reflection

AI assistance made it faster to explore the existing code, work through small test-first changes, and improve documentation. It was most useful when I supplied the project constraints and asked for focused changes that could be checked against the current tests. It also made mistakes and sometimes produced suggestions that did not match the app's current behavior, so I reviewed the changes, checked the relevant API and UI behavior, and ran the backend and frontend suites instead of treating generated code as correct by default. The tools helped with iteration, but I remain responsible for the design choices, verification, and final project behavior.

## Prerequisites

- Node.js 20 or newer
- npm
- PowerShell on Windows (commands below use `npm.cmd` where applicable)

## Run locally

The frontend and backend run as separate processes. Use two PowerShell terminals from the repository root.

### 1. Install backend dependencies and configure the environment

In terminal 1:

```powershell
cd backend
npm install
Copy-Item .env.example .env
```

#### Generate and enter the JWT secret

The backend **requires** `JWT_SECRET` to start. Generate a strong random secret in PowerShell while your current directory is `backend/`:

```powershell
node -p "require('node:crypto').randomBytes(64).toString('hex')"
```

Copy the 128-character hexadecimal value printed in the terminal. Open the local environment file:

```powershell
notepad .env
```

Find the line below and replace only the placeholder after `=` with the value you generated:

```dotenv
JWT_SECRET=replace-with-a-long-random-secret
```

For example, the finished line should have this format (use your generated value, not this text):

```dotenv
JWT_SECRET=your-generated-128-character-hex-value
```

Save `.env` and close Notepad. Do not add quotes or spaces around the value. Keep the secret private and do not paste it into source files, screenshots, chat, or GitHub. The repository ignores `.env`; commit only `.env.example`. All running backend instances for the same environment must use the same secret. Changing it invalidates existing access tokens.

To provision a local platform admin, set `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in the same `backend/.env` file. `PORT` defaults to `4000`; `FRONTEND_URL` can be set to `http://localhost:5173`. The Vite proxy is used for normal local development.

### 2. Initialize and start the backend

In terminal 1, still in `backend/`:

```powershell
npm start
```

The SQLite database and schema are initialized automatically. The server seeds the configured platform admin at startup; if `ADMIN_EMAIL` or `ADMIN_PASSWORD` is absent, it logs that seeding was skipped. Seeding is idempotent and refuses to promote an existing non-platform-admin account. The API listens at `http://localhost:4000` by default. Keep this terminal running.

To add sample development data, open another terminal, go to `backend/`, and run `npm run seed:demo`. This command is skipped in production.

### 3. Install and start the frontend

In terminal 2, from the repository root:

```powershell
cd frontend
npm install
npm run dev
```

Open the URL Vite prints, normally `http://localhost:5173`. Requests under `/api` are proxied to `http://localhost:4000`. Keep both servers running; use Ctrl+C in each terminal to stop them.

### Environment variables

Backend configuration lives in `backend/.env`:

| Variable | Purpose | Default |
| --- | --- | --- |
| `PORT` | Backend HTTP port | `4000` |
| `JWT_SECRET` | Signs and verifies access tokens | Configure a local secret |
| `JWT_EXPIRES_IN` | Access token lifetime | `10m` |
| `FRONTEND_URL` | Optional allowed frontend origin(s), comma-separated | `http://localhost:5173` in the example |
| `ADMIN_NAME` | Seeded platform admin display name | No account is seeded if seed credentials are absent |
| `ADMIN_EMAIL` | Seeded platform admin email | No account is seeded if absent |
| `ADMIN_PASSWORD` | Seeded platform admin password | No account is seeded if absent |

For a hosted backend, add `JWT_SECRET` in the hosting provider's server-side environment-variable settings for each environment you deploy (such as Production and Preview). Generate a separate secret for each environment, keep it consistent across instances in that environment, and redeploy after changing it. Never put the secret in frontend `VITE_*` variables; frontend variables are exposed to browser code.

Public registration permits Customer, Organiser, and operational Admin roles. `platform_admin` cannot be selected during registration; it is created through the configured seed.

## Test and quality commands

Run each command from the corresponding app directory:

```powershell
cd backend
npm.cmd test

cd ../frontend
npm.cmd test
npm.cmd run lint
npm.cmd run build
```

The backend uses Node's test runner and Supertest. The frontend uses Vitest and React Testing Library. See the [test report](docs/TEST_REPORT.md) for the latest recorded totals.

GitHub Actions runs backend tests and frontend tests, lint, and build on pushes to `main`/`master` and pull requests targeting those branches. The workflow is [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

## Repository layout

```text
backend/   Express API, SQLite schema and seeds, backend tests
frontend/  React application, Vite configuration, frontend tests
docs/      Project, technical, implementation, and test documentation
```

## Screenshots

### Homepage
![Homepage](screenshots/home_page.png)
![Homepage Tablet View](screenshots/home_page_tablet_view.png)

### Event Listing
![Event Listing](screenshots/event_page.png)

### Event Details
![Event Details](screenshots/event_detail.png)

### Login
![Login](screenshots/login_page.png)

### Dashboard
![Admin Dashboard](screenshots/admin_dashboard.png)
![Platform Admin Dashboard](screenshots/platform_admin_dashboard.png)
![Admin Dashboard Page](screenshots/admin_dashboard_page.png)

### Registration 
![Registration Tablet](screenshots/register_page_tablet_view.png)
![Registration Mobile](screenshots/register_page_mobile_view.png)
