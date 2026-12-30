# Momken Network Manager (MNM)

Vendor-agnostic cloud management for wireless Internet service providers (WISPs). MNM is designed to connect customer networks to the cloud through outbound, mutually authenticated connections, so sites behind NAT or CGNAT do not need public IP addresses or inbound port forwarding.

## Platform foundation

- **Web:** Next.js App Router, React 19, TypeScript, Tailwind CSS v4 and shadcn/ui conventions.
- **API:** NestJS modular monolith with TypeORM.
- **Identity:** Tenant registration, tenant-scoped login, Argon2id password hashing, short-lived JWT access tokens and role-based access control.
- **Edge onboarding:** Tenant-scoped sites, connector registration, expiring one-time bootstrap tokens and replay-safe enrollment state.
- **Databases:** PostgreSQL production default; selectable MySQL, MariaDB and SQLite providers.
- **Edge runtime:** Go connector with outbound MQTT/TLS, connector certificate identity checks, heartbeat publishing and bounded reconnect behavior.
- **Infrastructure:** Local PostgreSQL, Redis and MQTT via Docker Compose.
- **CI:** GitHub Actions workspace checks, PostgreSQL migrations, tests, builds and Go race tests.

## Tenant workspace

Open the Next.js app to register a tenant or sign in. The workspace loads tenant-scoped sites and connectors from the API and supports site creation and connector enrollment. A bootstrap token is displayed only in the creation response and in the current page memory; copy it before dismissing the panel.

Set `CORS_ORIGIN` in the repository-root `.env` to the exact frontend origin (comma-separated for multiple trusted origins). Copy `apps/web/.env.example` to `apps/web/.env.local` and set `NEXT_PUBLIC_API_URL` to the API base URL. Do not use wildcard CORS origins.

## Start locally

```sh
cp .env.example .env
docker compose up -d
pnpm install
pnpm --filter @mnm/api migration:run
pnpm dev:api
pnpm dev:web
```

## API

- Health: `GET /api/health`
- Register tenant: `POST /api/auth/register`
- Login: `POST /api/auth/login`
- Tenant context: `GET /api/tenant/context` (Bearer token required)
- Create site: `POST /api/sites` (admin or operator)
- List sites: `GET /api/sites`
- List tenant-scoped connectors: `GET /api/edge/connectors` (optional `siteId` query parameter)
- Register connector: `POST /api/sites/connectors` (admin; returns one-time bootstrap token)
- Redeem bootstrap token: `POST /api/edge/enroll` (public, one-time token)
- Revoke connector: `POST /api/edge/connectors/:id/revoke` (admin)

Connector enrollment JSON: `bootstrapToken` and optional `agentVersion`. Site creation JSON: `name`, `slug`, optional `location`. Connector creation JSON: `name`, `siteId`, `kind` (`linux_go` or `mikrotik_routeros`).

## Security boundary

Bootstrap tokens are stored only as SHA-256 digests, expire, and are atomically single-use. Redeeming one leaves the connector in `awaiting_certificate`; it does not establish a trusted connector identity or permit MQTT access. The API can request CA-backed certificates through Vault PKI and the Go connector supports outbound mTLS MQTT. The production Mosquitto configuration requires client certificates and contains connector-scoped ACL examples, but the live broker ACL, certificate revocation/rotation propagation and end-to-end NAT/CGNAT interoperability still require deployment verification. The web client keeps access tokens in memory only; a page refresh requires signing in again.
