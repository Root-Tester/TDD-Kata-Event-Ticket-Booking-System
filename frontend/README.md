# EventSphere frontend

The frontend is a React 19 single-page application served locally by Vite. It contains the public event discovery and booking experience, account/profile screens, and role-based organiser and administration dashboards. Tailwind CSS provides styling. Vitest and React Testing Library cover UI behavior. On Vercel, Vite builds the static frontend into the repository-root `public/` directory; the Express API and frontend share the same origin.

## Requirements

- Node.js 22 (Vite 8 and the Vercel deployment are pinned to Node.js 22)
- npm
- The backend running at `http://localhost:4000` for API-backed features

## Install and run

Open PowerShell at the repository root and run:

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). The Vite development server forwards `/api` requests to `http://localhost:4000`; start the backend separately using the [root setup guide](../README.md#run-the-project-locally).

## Checks

Run from `frontend/`:

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run build
```

`npm.cmd test` runs Vitest once. Use `npm.cmd run test:watch` for an interactive watch session. `npm.cmd run build` writes the production bundle to `../public/` for Vercel. `npm.cmd run preview` serves that build locally.
