# MNM architecture

MNM is a modular control plane with outbound edge connectivity.

- **Web:** Vite + React SPA using TanStack Router and the shadcn-admin UI foundation; Nginx serves static assets and proxies same-origin `/api` requests to NestJS. Browser clients never connect directly to customer networks.
- **API:** NestJS modular monolith; tenant context is resolved server-side.
- **Edge:** Go connector initiates outbound authenticated sessions from each customer site.
- **Messaging:** MQTT is the target transport; local Compose broker is development-only.
- **Persistence:** TypeORM with PostgreSQL as the production default. MySQL, MariaDB and SQLite are selectable for compatible deployments.

## Trust boundaries

A connector identity is scoped to one tenant and site. Production broker access must enforce mTLS, per-identity ACLs, certificate rotation and revocation. The development MQTT configuration intentionally does not implement these controls and must never be exposed publicly.

Remote operations are not implemented in this foundation. Future commands must be typed, allow-listed, capability-checked, authorized and audited. No arbitrary shell execution is exposed.
