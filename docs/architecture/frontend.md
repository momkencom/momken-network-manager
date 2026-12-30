# MNM frontend architecture

The management UI is a Vite + React 19 + TypeScript single-page application. TanStack Router owns file-based routes, TanStack Query manages server state, and the UI foundation is adapted from [satnaing/shadcn-admin](https://github.com/satnaing/shadcn-admin) under its MIT license.

## UX and localization

- Arabic RTL and dark mode are the initial defaults; the layout remains responsive and supports the template appearance controls.
- Shared application shell: collapsible right-side navigation, tenant workspace switcher, user menu, quick navigation, and theme/configuration controls.
- Network routes: overview, sites, connectors, devices, and telemetry.
- Management forms are hidden according to the current role: admin/operator for sites and devices, admin for connector enrollment. The API remains the authoritative authorization boundary.

## API and session boundary

- The browser uses the same-origin `/api` path. In development, Vite proxies it to the local NestJS API; in production, Nginx proxies it to the internal `api:3001` service.
- Login and registration use the existing tenant-scoped NestJS endpoints. The short-lived access token is held in memory only; a page reload requires signing in again. No access token is persisted in localStorage or a JavaScript-readable cookie.
- Dashboard counts, sites, connectors, devices, and telemetry are loaded from the real API. Empty states are shown when there is no data; the UI does not fabricate device metrics or telemetry.
- Connector bootstrap tokens are shown once after creation and can be copied by the operator.

## Production container

`apps/web/Dockerfile` builds the Vite assets and copies `dist/` into an Nginx static image. `apps/web/nginx.conf` provides SPA history fallback and the internal `/api/` reverse proxy. The Coolify web service exposes only port 80; the API, PostgreSQL, and Redis remain on the private Compose network.
