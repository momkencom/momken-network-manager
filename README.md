# Momken Network Manager (MNM)

Vendor-agnostic cloud management for wireless Internet service providers (WISPs). MNM connects customer networks to the cloud through outbound, mutually authenticated connections, so sites behind NAT or CGNAT do not need public IP addresses or inbound port forwarding.

## Product scope

- Multi-tenant organizations, sites, users, roles, devices and audit trails.
- MikroTik RouterOS native agent and a Go-based Linux/Docker edge connector.
- Vendor adapters for MikroTik, Ubiquiti, TP-Link Omada, TOTOLINK and generic SNMP devices.
- Monitoring, inventory, discovery, topology, alerts, traffic analytics, configuration workflows and remote operations according to each device's actual capabilities.
- PostgreSQL-first deployment with a persistence layer designed for PostgreSQL, MySQL, MariaDB and SQLite.
- Arabic/English interface with RTL support.

## Architecture

MNM starts as a modular NestJS application with event-driven edge connectivity. It deliberately avoids premature microservices. The web application uses Next.js App Router, React, TypeScript and shadcn/ui. The Go connector performs local discovery and vendor protocol operations; the RouterOS script agent provides a lightweight onboarding path.

See:
- [Architecture](docs/architecture/overview.md)
- [Architecture decisions](docs/adr/0001-platform-foundation.md)
- [Roadmap](docs/roadmap.md)
- [Security model](docs/security/threat-model.md)
- [Vendor support matrix](docs/vendors/support-matrix.md)
- [Development guide](CONTRIBUTING.md)

## Repository layout

```text
apps/api          NestJS control plane
apps/web          Next.js management console
apps/docs         Product and developer documentation
services/connector Go edge connector
services/worker   Background jobs
agents/routeros   RouterOS onboarding scripts
packages/*        Shared contracts, persistence, SDK, UI and config
infrastructure/* Local development and deployment assets
docs/*            Architecture, security, vendor and product docs
```

## Development status

This repository is in the foundation phase. Architecture and contracts are being established before implementing vendor-specific write operations. Device capabilities are explicit; unsupported operations must be reported as unsupported rather than simulated.

## Security baseline

- Outbound-only site connectivity; no customer-side inbound ports required.
- Per-connector identity and certificate lifecycle.
- Tenant and site isolation enforced server-side.
- Read-only monitoring by default; privileged changes require explicit permissions and audit records.
- Secrets never belong in source control or browser-visible configuration.
- Remote command execution uses typed, allow-listed operations, not arbitrary shell or RouterOS text.

## License

TBD.
