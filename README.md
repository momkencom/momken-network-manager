# Momken Network Manager (MNM)

Vendor-agnostic cloud management for wireless Internet service providers (WISPs). MNM is designed to connect customer networks to the cloud through outbound, mutually authenticated connections, so sites behind NAT or CGNAT do not need public IP addresses or inbound port forwarding.

## Platform foundation

- **Web:** Vite, React 19, TypeScript, TanStack Router, Tailwind CSS v4 and the RTL-capable shadcn-admin UI foundation.
- **API:** NestJS modular monolith with TypeORM.
- **Identity:** Tenant registration, tenant-scoped login, Argon2id password hashing, short-lived JWT access tokens and role-based access control.
- **Edge onboarding:** Tenant-scoped sites, connector registration, expiring one-time bootstrap tokens and replay-safe enrollment state.
- **Device inventory:** Tenant-scoped vendor-neutral device records, site/connector binding and explicit unknown status until real telemetry arrives.
- **Databases:** SQLite (better-sqlite3) is the zero-configuration development default; PostgreSQL is the production default. MySQL and MariaDB are also selectable providers.
- **Edge runtime:** Go connector skeleton with graceful shutdown and health endpoint.
- **Infrastructure:** Optional local PostgreSQL, Redis and MQTT services via Docker Compose.
- **CI:** GitHub Actions workspace checks, PostgreSQL migrations, tests, builds and Go race tests.

## Start locally

```sh
cp .env.example .env
pnpm install
pnpm --filter @mnm/api migration:run
pnpm dev:api
pnpm dev:web
```

SQLite database file is created automatically at apps/api/data/mnm.sqlite when commands run from the API workspace. No database container is required for the default development setup. To use the optional local infrastructure services, run docker compose up -d postgres redis mqtt.

To use PostgreSQL explicitly, set DB_TYPE=postgres and configure DATABASE_URL. Production defaults to PostgreSQL when DB_TYPE is not set. CI continues to run PostgreSQL migration and integration checks, alongside SQLite portability tests.

## API

- Health: GET /api/health
- Register tenant: POST /api/auth/register
- Login: POST /api/auth/login
- Tenant context: GET /api/tenant/context (Bearer token required)
- Create site: POST /api/sites (admin or operator)
- List sites: GET /api/sites
- Register connector: POST /api/sites/connectors (admin; returns one-time bootstrap token)
- Redeem bootstrap token: POST /api/edge/enroll (public, one-time token)
- Revoke connector: POST /api/edge/connectors/:id/revoke (admin)
- List devices: GET /api/devices (optional siteId query)
- Register device: POST /api/devices (admin or operator)

Device vendors: mikrotik, ubiquiti, tp_link, totolink, generic_snmp. New devices remain unknown until real observations arrive; the inventory API does not accept device credentials.

Connector enrollment JSON: bootstrapToken and optional agentVersion. Site creation JSON: name, slug, optional location. Connector creation JSON: name, siteId, kind (linux_go or mikrotik_routeros).

## Security boundary

Bootstrap tokens are stored only as SHA-256 digests, expire, and are atomically single-use. Redeeming one leaves the connector in awaiting_certificate; it does not establish a trusted connector identity or permit MQTT access. Production onboarding remains blocked until CSR validation, CA-backed certificate issuance, mTLS, per-connector broker ACLs, certificate rotation/revocation propagation and real NAT/CGNAT connectivity tests are implemented.
