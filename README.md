# Momken Network Manager (MNM)

Vendor-agnostic cloud management for wireless Internet service providers (WISPs). MNM connects customer networks to the cloud through outbound, mutually authenticated connections, so sites behind NAT or CGNAT do not need public IP addresses or inbound port forwarding.

## Platform foundation

- **Web:** Next.js App Router, React 19, TypeScript, Tailwind CSS v4 and shadcn/ui conventions.
- **API:** NestJS modular monolith with TypeORM.
- **Identity:** Tenant registration, tenant-scoped login, Argon2id password hashing, short-lived JWT access tokens and role-based access control.
- **Databases:** PostgreSQL production default; selectable MySQL, MariaDB and SQLite providers.
- **Edge:** Go connector skeleton with graceful shutdown and health endpoint.
- **Infrastructure:** Local PostgreSQL, Redis and MQTT via Docker Compose.
- **CI:** GitHub Actions workspace checks, PostgreSQL migrations, tests, builds and Go race tests.

## Start locally

```sh
cp .env.example .env
docker compose up -d
pnpm install
pnpm --filter @mnm/api migration:run
pnpm dev:api
pnpm dev:web
```

Run the connector from `services/connector` with `go run ./cmd/connector`.

## API

- Health: `GET /api/health`
- Register tenant: `POST /api/auth/register`
- Login: `POST /api/auth/login`
- Tenant context: `GET /api/tenant/context` (Bearer token required)
- Admin authorization check: `GET /api/tenant/admin-check` (admin role required)

Registration JSON fields: `organizationName`, `tenantSlug`, `email`, `password`. Passwords must contain at least 12 characters. Login fields: `tenantSlug`, `email`, `password`.

## Documentation

- [Architecture](docs/architecture/overview.md)
- [Tenant identity and security](docs/architecture/tenant-security.md)
- [Architecture decision 0001](docs/adr/0001-platform-foundation.md)
- [Development guide](CONTRIBUTING.md)

## Security boundary

The API revalidates the active tenant membership and role for every authenticated request. Tenant context comes from the verified token, never from a client-supplied tenant header. Tenant-owned repositories must always scope queries by that tenant ID.

The Compose MQTT listener is anonymous and intended only for local development. Production connector onboarding remains blocked until mTLS, per-connector broker ACLs, certificate lifecycle and revocation are implemented and tested. The Go connector currently exposes health only; discovery and remote management are not yet implemented.
