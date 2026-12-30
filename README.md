# Momken Network Manager (MNM)

Vendor-agnostic cloud management for wireless Internet service providers (WISPs). MNM connects customer networks to the cloud through outbound, mutually authenticated connections, so sites behind NAT or CGNAT do not need public IP addresses or inbound port forwarding.

## Foundation

- **Web:** Next.js App Router, React, TypeScript, Tailwind CSS v4 and shadcn/ui conventions.
- **API:** NestJS modular monolith with TypeORM.
- **Databases:** PostgreSQL production default; selectable MySQL, MariaDB and SQLite providers.
- **Edge:** Go connector skeleton with graceful shutdown and health endpoint.
- **Infrastructure:** Local PostgreSQL, Redis and MQTT via Docker Compose.
- **CI:** GitHub Actions typecheck, tests, builds, Go race tests and vet.

## Start locally

```sh
cp .env.example .env
docker compose up -d
pnpm install
pnpm dev:api
pnpm dev:web
```

Run the Go connector from `services/connector` with `go run ./cmd/connector`.

## Endpoints

- API: `GET http://localhost:3001/api/health`
- Connector: `GET http://localhost:8081/healthz`
- Web: `http://localhost:3000`

## Documentation

- [Architecture](docs/architecture/overview.md)
- [Architecture decision 0001](docs/adr/0001-platform-foundation.md)
- [Development guide](CONTRIBUTING.md)

## Security status

The Compose MQTT listener is anonymous and intended only for local development. Production onboarding remains blocked until TLS/mTLS, connector identity, broker ACLs, certificate lifecycle, tenant authorization and audit controls are implemented and tested. The connector currently exposes health only; discovery and remote management are not yet implemented.

Device operations must be capability-driven. Unsupported operations must be reported as unsupported, never simulated.
