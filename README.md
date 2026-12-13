# TDD Kata: Event Ticket Booking System

**EventSphere** is a full-stack web application for discovering events and booking tickets. Visitors can browse and search upcoming events. Customers can book tickets and manage their bookings. Organisers can create and manage their own events. Operational admins can review platform activity, while a seeded platform admin has platform-wide administration and moderation tools.

Event ownership and permissions are enforced by the backend. Events display the poster's available name and contact details. Ticket prices are entered in Indian rupees and stored as integer paise.

## Project documentation

- [Project guide](docs/PROJECT_GUIDE.md): product features, user roles, and workflows.
- [Technical reference](docs/TECHNICAL_REFERENCE.md): architecture, API routes, data, and security.
- [Test report](docs/TEST_REPORT.md): recorded suite results and test scope.
- [Implementation notes](docs/IMPLEMENTATION_LOG.md): implementation decisions and history.
- [Frontend guide](frontend/README.md): frontend-specific setup and commands.

## Technology

- **Frontend:** React 19, Vite, Tailwind CSS 4, Vitest, and React Testing Library.
- **Backend:** Node.js ES modules, Express 5, Zod validation, bcrypt password hashing, JWT access tokens, and better-sqlite3.
- **Database:** SQLite, created locally under `backend/.data/`.

## Prerequisites

- Node.js 20 or newer
- npm
- Git (when cloning the repository)
- PowerShell on Windows (examples use PowerShell syntax)

## Run the project locally

The API and web app run in separate terminals. The commands below assume you opened PowerShell in the repository root.

If you have not cloned the repository yet:

```powershell
git clone https://github.com/Root-Tester/TDD-Kata-Event-Ticket-Booking-System.git
Set-Location TDD-Kata-Event-Ticket-Booking-System
```

### 1. Install backend dependencies and create its environment file

In terminal 1:

```powershell
cd backend
npm.cmd install
Copy-Item .env.example .env
```

If `backend/.env` already exists, keep it and skip `Copy-Item` so you do not overwrite your local settings.

### 2. Generate a JWT secret and paste it into `backend/.env`

The backend requires `JWT_SECRET`; it will stop during startup if the variable is missing. While still in the `backend/` directory, run:

```powershell
node -p "require('node:crypto').randomBytes(64).toString('hex')"
```

Copy the 128-character hexadecimal value printed by the command. Open the environment file:

```powershell
notepad .env
```

In Notepad, find this line:

```dotenv
JWT_SECRET=replace-with-a-long-random-secret
```

Replace only the text after `=` with the generated value. The final line should look like this, using your real generated value in place of the example:

```dotenv
JWT_SECRET=paste-your-generated-value-here
```

Do not include quotes or spaces around the value. Save the file and close Notepad. Keep the value private: do not commit `.env`, paste the secret into source code, or expose it in screenshots or messages. `.env` is excluded by `.gitignore`; commit `.env.example` only. Use the same secret for all backend instances in one environment. Changing it invalidates existing access tokens.

### 3. Configure the local platform administrator

In the same `backend/.env` file, replace the example values for:

```dotenv
ADMIN_NAME=Platform Administrator
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=replace-with-a-strong-local-password
```

Choose a local password and email you control. The platform admin is seeded from these values when the backend starts. If `ADMIN_EMAIL` or `ADMIN_PASSWORD` is missing, the API can start but no platform admin is seeded. Public registration cannot create this role.

The other backend settings in `.env.example` are:

| Variable | Purpose | Default/example |
| --- | --- | --- |
| `PORT` | Backend HTTP port | `4000` |
| `JWT_SECRET` | Signs and verifies access tokens; required | Generate a local secret using the command above |
| `JWT_EXPIRES_IN` | Access-token lifetime | `10m` |
| `FRONTEND_URL` | Allowed browser origin(s) for direct API requests, comma-separated | `http://localhost:5173` |
| `ADMIN_NAME` | Seeded platform admin display name | `Platform Administrator` |
| `ADMIN_EMAIL` | Seeded platform admin email | Example value in `.env.example` |
| `ADMIN_PASSWORD` | Seeded platform admin password | Replace with a strong local value |

Never use the example credentials or JWT value for a public deployment.

### 4. Start the backend

In terminal 1, still in `backend/`:

```powershell
npm.cmd start
```

The API starts at `http://localhost:4000` by default. SQLite tables are initialized automatically and the configured platform administrator is seeded. Keep the terminal open while using the app. To add a sample event for local development, run `npm.cmd run seed:demo` from `backend/`; this command refuses to run when `NODE_ENV=production`.

### 5. Install and start the frontend

Open terminal 2 at the repository root:

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Open the URL printed by Vite, normally `http://localhost:5173`. The Vite development server forwards `/api` requests to the local backend at `http://localhost:4000`. Both terminals must remain open. Press Ctrl+C in each terminal to stop its server.

The local SQLite database is created under `backend/.data/`. It is ignored by Git and is not included in a clone. Back up this directory if you need to preserve local development data.

## Project workflows

- **Customer:** register, browse/search events, view event details and poster contact information, book tickets, manage eligible bookings, and edit profile/password.
- **Organiser:** register with an organisation, create and publish events, manage inventory and bookings for owned events, and edit profile/password. The API assigns event ownership from the signed-in account.
- **Admin:** view operational activity and reported-event information. This role does not have event moderation write access.
- **Platform Admin:** seeded from backend environment settings; manage platform-wide administration, moderation, analytics, bookings, and audit information.

The MVP does not include payment processing, refunds, email verification, OTP/SMS, email-based password recovery, ticket tiers, or seat maps. See the [project guide](docs/PROJECT_GUIDE.md) for the full product explanation and limitations.

## Run tests and quality checks

Run commands from each app directory:

```powershell
cd backend
npm.cmd test

cd ../frontend
npm.cmd test
npm.cmd run lint
npm.cmd run build
```

The latest recorded test report lists **331 backend tests passing** and **46 frontend tests passing**. Frontend lint and production build passed in that verification. See [docs/TEST_REPORT.md](docs/TEST_REPORT.md) for details; rerun the commands for current results.

GitHub Actions runs the backend tests and frontend tests, lint, and build on pushes to `main`/`master` and pull requests targeting those branches. The workflow is [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

## Deployment status: Vercel

The GitHub Actions workflow currently performs CI checks; it does **not** deploy the app. Vercel CLI and the global Vercel agent connection have been set up, but this repository has not been linked to a Vercel project and automatic deployments are not enabled yet.

The current backend stores users, events, and bookings in a local SQLite file. Vercel Functions do not provide a durable local filesystem for this database; [Vercel's serverless storage guidance](https://vercel.com/i/serverless-container-storage) recommends external storage for data that must persist. The Vite `/api` proxy is for local development only. Deploying the frontend by itself will not provide the API, and deploying this SQLite backend to serverless functions would not safely persist application data.

Before enabling automatic Vercel deployments, the app needs a production persistence plan (for example, moving the backend database to a managed database compatible with the application). The backend must also be adapted to that database and verified. After that, connect the GitHub repository to the Vercel project(s), configure the required server-side environment variables such as `JWT_SECRET`, database credentials, and `ADMIN_*`, then enable production deployment for pushes to the production branch. Do not put backend secrets in frontend `VITE_*` variables.

## My AI Usage

I used AI tools as development assistants while building and refining this project. Prompt history is available in the [`prompts/`](prompts/) folder.

- **GitHub Copilot** helped implement backend API and service work and supported test-driven development by drafting and refining unit and integration tests. The archived prompts cover registration, events, bookings, and validation.
- **Google Gemini through Antigravity CLI** was used for red/green TDD iterations, including customer login and refresh-token sessions, and later full-stack integration, seeded-admin setup, and UI improvements. Transcripts are in [`prompts/antigravity_Cli/`](prompts/antigravity_Cli/).
- **OpenAI Codex (ChatGPT)** helped complete and review code changes, investigate test failures, implement event poster contact and ownership behavior, and improve project documentation. The project prompt is in [`prompts/codex/`](prompts/codex/).
- **Claude** is represented by two shared-conversation links in [`prompts/claude/claude_ai_chat_history_link.txt`](prompts/claude/claude_ai_chat_history_link.txt). The transcripts are not stored in the repository, so specific implementation tasks are not attributed to those sessions.

### Reflection

AI tools made it faster to understand the existing code, iterate through test-first changes, and improve documentation. They were most useful when given clear project constraints and focused tasks that could be checked against the current implementation. They also made mistakes and sometimes suggested changes that did not match the app's behavior. I reviewed the generated changes and verified them with the test suites rather than treating generated code as correct by default. I remain responsible for the design decisions and final behavior of the project.

## Repository layout

```text
backend/   Express API, SQLite schema and seeds, backend tests
frontend/  React application, Vite configuration, frontend tests
docs/      Project, technical, implementation, and test documentation
prompts/   AI-assisted development prompts and available transcripts
```

## Screenshots

### Homepage

![Homepage](screenshots/home_page.png)
![Homepage tablet view](screenshots/home_page_tablet_view.png)

### Events

![Event listing](screenshots/event_page.png)
![Event details](screenshots/event_detail.png)

### Account and dashboards

![Login](screenshots/login_page.png)
![Admin dashboard](screenshots/admin_dashboard.png)
![Platform admin dashboard](screenshots/platform_admin_dashboard.png)
![Admin dashboard page](screenshots/admin_dashboard_page.png)
![Registration tablet view](screenshots/register_page_tablet_view.png)
![Registration mobile view](screenshots/register_page_mobile_view.png)
