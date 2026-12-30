# ADR 0001: Platform foundation

- Status: Accepted
- Date: 2026-12-30

## Decision

Use a pnpm TypeScript workspace containing a Next.js web console and NestJS API, plus an independently built Go edge connector. Keep the API a modular monolith until scale or ownership boundaries justify service extraction.

Use TypeORM behind application persistence boundaries. PostgreSQL is the production default; MySQL, MariaDB and SQLite are optional deployment providers whose migrations and integration behavior must be verified independently.

## Consequences

- Shared TypeScript tooling and one CI workflow for web/API.
- Go remains independently testable and deployable.
- Device protocol support is capability-driven; no universal vendor feature assumptions.
- MQTT production security is mandatory before customer onboarding.
