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
- **Backend:** Node.js ES modules, Express 5, Zod validation, bcrypt password hashing, JWT access tokens, `better-sqlite3` for SQLite tests/local fallback, and `@libsql/client` for Turso/libSQL.
- **Database:** Vercel uses Turso/libSQL. Local backend uses Turso when both `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` are set; otherwise it uses SQLite under `backend/.data/`. Automated tests always use isolated SQLite fixtures.

## Prerequisites

- Node.js 24 (used locally, in CI, and on Vercel)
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
| `JWT_EXPIRES_IN` | Access-token lifetime | `10m` in `.env.example`; Vercel Production is currently set to `1h` |
| `FRONTEND_URL` | Allowed browser origin(s) for direct API requests, comma-separated | `http://localhost:5173` |
| `ADMIN_NAME` | Seeded platform admin display name | `Platform Administrator` |
| `ADMIN_EMAIL` | Seeded platform admin email | Example value in `.env.example` |
| `ADMIN_PASSWORD` | Seeded platform admin password | Replace with a strong local value |
| `TURSO_DATABASE_URL` | Optional local use; required for Vercel | Turso/libSQL database URL |
| `TURSO_AUTH_TOKEN` | Optional local use; required for Vercel | Auth token for the Turso database |

Never use the example credentials or JWT value for a public deployment.

### 4. Start the backend

In terminal 1, still in `backend/`:

```powershell
npm.cmd start
```

The API starts at `http://localhost:4000` by default. It initializes the configured database and seeds the configured platform administrator. With both Turso variables configured, local requests use the same remote Turso database as that environment; without them, the backend uses SQLite under `backend/.data/`. Keep the terminal open while using the app. The demo seeder is restricted to local SQLite so it cannot insert sample data into a shared Turso database.

### 5. Install and start the frontend

Open terminal 2 at the repository root:

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Open the URL printed by Vite, normally `http://localhost:5173`. The Vite development server forwards `/api` requests to the local backend at `http://localhost:4000`. Both terminals must remain open. Press Ctrl+C in each terminal to stop its server.

When SQLite is selected, its database file is created under `backend/.data/`. It is ignored by Git and is not included in a clone. When Turso is selected, local changes are made to that remote database and are shared with its other connected deployments. Backend tests set `NODE_ENV=test` and use SQLite fixtures regardless of Turso credentials; do not point destructive test commands at production data.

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

The latest recorded run lists **332 backend tests passing** and **49 frontend tests passing**. Frontend lint and the production build also passed. See [docs/TEST_REPORT.md](docs/TEST_REPORT.md) for the run date, commands, and verification limits; rerun the commands for fresh results.

GitHub Actions runs the backend tests and frontend tests, lint, and build on pushes to `main`/`master` and pull requests targeting those branches. The workflow is [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

## Deploy to Vercel

The repository is configured as one Vercel project: Vercel builds the React frontend into the root `public/` directory and runs the Express API from the root `app.js` entry point. The deployed frontend calls `/api` on the same origin. Production data is stored in Turso (libSQL), because Vercel function filesystems are temporary and must not hold the SQLite database.

### 1. Provision Turso through Vercel Marketplace

In the Vercel team dashboard, open **Marketplace**, choose [Turso Cloud](https://vercel.com/marketplace/tursocloud), and install its **database** product. Connect it to the `eventsphere` Vercel project and select **Production**. Accept Turso's marketplace terms if prompted. Turso provisions the remote SQLite-compatible database and injects `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` into the selected Vercel environment. The current project resource is named `eventsphere-db`.

The deployed backend uses `@libsql/client` to connect to the Vercel Marketplace database. Do not create or upload a SQLite database file to Vercel: function filesystems are temporary. New database tables are initialized automatically when the API starts. A newly provisioned Turso database starts empty; Vercel does not copy local data from `backend/.data/`.

### 2. Import the GitHub repository into Vercel

1. In Vercel, choose **Add New > Project**, then import `Root-Tester/TDD-Kata-Event-Ticket-Booking-System`.
2. Set the project **Root Directory** to the repository root (`.`), not `frontend/` or `backend/`.
3. Leave **Output Directory** unset/default; do not set it to `dist`. Vercel needs to find the root `app.js` Express entry point, and serves generated assets from `public/`.
4. Use the repository's `vercel.json` settings: Express framework, `npm install --include=optional`, and `npm run build`. The root package pins Vercel to Node.js 24. The Express entry serves the React page for browser routes and loads the backend only for `/api/*` requests.
5. Keep the Git repository connected. Vercel then creates preview deployments for pull requests and deploys commits pushed to the configured production branch (the Git provider's default branch unless changed in Vercel).

### 3. Configure application environment variables

Turso's Marketplace integration supplies `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` for the environment you connected in step 1. For Preview deployments, connect the database resource to Preview too, or configure a separate Turso database and its credentials. For `vercel dev`, pull the desired environment with the Vercel CLI or set both Turso variables in `backend/.env`.

In **Project > Settings > Environment Variables**, configure these application variables server-side for **Production**. Configure Preview (and Development if used) as appropriate. Vercel reads them from project settings; do not commit a `.env` file or put secrets in GitHub.

| Variable | Value |
| --- | --- |
| `TURSO_DATABASE_URL` | Injected by the Turso Marketplace integration; don't add a duplicate manually |
| `TURSO_AUTH_TOKEN` | Injected by the Turso Marketplace integration; keep it secret |
| `JWT_SECRET` | A fresh random secret. Generate locally with `node -p "require('node:crypto').randomBytes(64).toString('hex')"` and paste its output into Vercel. |
| `JWT_EXPIRES_IN` | Access-token lifetime. Current Production setting: `1h`; `10m` is the application default when unset. |
| `ADMIN_NAME` | Name for the initial Platform Admin account |
| `ADMIN_EMAIL` | Email for the initial Platform Admin account |
| `ADMIN_PASSWORD` | A unique, strong password for the initial Platform Admin account |

Do not prefix these backend values with `VITE_`. Never commit real credentials or put database, JWT, or admin secrets in frontend variables. The Platform Admin is seeded from `ADMIN_*` when the API starts. After adding or changing environment variables, trigger a redeployment so the deployment receives them.

### 4. Deploy and check the app

Deploy the project from Vercel, or push a commit to the connected production branch. Once the deployment is Ready, check `/api/health`; it should return HTTP 200 with a JSON success response. Check `/api/events`; a new database returns an empty event list until events are added. Register a test account and sign in using the Platform Admin credentials configured above. Future pushes to the production branch deploy automatically; pull requests receive Vercel preview deployments. Page visits on deployment-specific Vercel URLs redirect to the canonical production host so browser cookies remain on one host. The current `eventsphere` project has Vercel SSO Deployment Protection disabled so the public app and API are reachable without a Vercel account; EventSphere still enforces its own account authentication and role permissions. If you enable Vercel Deployment Protection later, visitors will need Vercel access as well.

For local development, provide both Turso variables in `backend/.env` to connect to Turso; if either is absent, the backend uses SQLite. Automated backend tests always select SQLite. Do not run destructive test commands against a shared Turso database. Vercel configuration references: [Express on Vercel](https://vercel.com/docs/frameworks/backend/express), [Git deployments](https://vercel.com/docs/deployments/git), and [Marketplace storage](https://vercel.com/docs/marketplace-storage).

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
backend/   Express API, local SQLite and remote Turso adapters/seeds, backend tests
frontend/  React application, Vite configuration, frontend tests
docs/      Project, technical, implementation, and test documentation
prompts/   AI-assisted development prompts and available transcripts
```

## Screenshots

### Homepage

<p align="center"><img src="screenshots/home_page.png" alt="Homepage" /></p>

<p align="center"><img src="screenshots/home_page_tablet_view.png" alt="Homepage tablet view" /></p>

### Events

<p align="center"><img src="screenshots/event_page.png" alt="Event listing" /></p>

<p align="center"><img src="screenshots/event_detail.png" alt="Event details" /></p>

### Account and dashboards

<p align="center"><img src="screenshots/login_page.png" alt="Login" /></p>

<p align="center"><img src="screenshots/admin_dashboard.png" alt="Admin dashboard" /></p>

<p align="center"><img src="screenshots/platform_admin_dashboard.png" alt="Platform admin dashboard" /></p>

<p align="center"><img src="screenshots/admin_dashboard_page.png" alt="Admin dashboard page" /></p>

<p align="center"><img src="screenshots/register_page_tablet_view.png" alt="Registration tablet view" /></p>

<p align="center"><img src="screenshots/register_page_mobile_view.png" alt="Registration mobile view" /></p>
