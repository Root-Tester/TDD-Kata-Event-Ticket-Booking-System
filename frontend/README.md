# EventSphere frontend

The frontend is a React 19 single-page application served locally by Vite. It contains the public event discovery and booking experience, account/profile screens, and role-based organiser and administration dashboards. Tailwind CSS provides styling. Vitest and React Testing Library cover UI behavior.

## Requirements

- Node.js 20 or newer
- npm
- The backend running at `http://localhost:4000` for API-backed features

## Install and run

Open PowerShell at the repository root and run:

```powershell
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). The Vite development server forwards `/api` requests to `http://localhost:4000`; start the backend separately using the [root setup guide](../README.md#run-locally).

## Checks

Run from `frontend/`:

```powershell
npm test
npm run lint
npm run build
```

`npm test` runs Vitest once. Use `npm run test:watch` for an interactive watch session. `npm run build` writes the production bundle to `dist/`; `npm run preview` serves that build locally.
