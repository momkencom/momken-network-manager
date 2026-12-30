# MNM production deployment (Coolify)

This Compose stack runs the Next.js dashboard, NestJS API, PostgreSQL, and Redis.
The browser uses the same origin for API requests: Next.js proxies /api/* to the
private API service. PostgreSQL, Redis, and the API have no published host ports.

## Coolify application

1. Use the existing Coolify project "Momken Network Manager" and its "production" environment.
2. Create a Docker Compose application from https://github.com/momkencom/momken-network-manager.
3. Select the main branch after this deployment PR has been reviewed and merged.
4. Set the Compose file path to deploy/compose.production.yaml.
5. Configure https://mnm.momken.com for service "web", port 3000.
6. Point the DNS A/AAAA record for mnm.momken.com to the Coolify server. DNS is not changed by this repository.

## Required Coolify runtime variables

Generate these in Coolify's encrypted environment settings. Do not commit them.

- POSTGRES_PASSWORD: long random password using URI-safe characters (hex is recommended).
- REDIS_PASSWORD: long random password.
- JWT_SECRET: at least 32 random bytes, encoded as hex or base64.
- JWT_ACCESS_TOKEN_TTL: optional; defaults to 900 seconds.

Do not expose PostgreSQL, Redis, or the API directly to the public Internet. The API
runs database migrations before starting the HTTP listener. PostgreSQL and Redis
data are persisted in named volumes.

## Edge connectivity prerequisites

This initial web/API stack does not enable the public MQTT listener or Vault PKI.
Do not set MQTT_INGESTION_URL until the broker, broker server certificate,
API subscriber certificate/key, CA bundle, and connector ACLs have been provisioned.
Do not enable connector enrollment until the Vault PKI address, role, and credentials
have been securely configured. These are separate infrastructure prerequisites; the
dashboard and API can be deployed without claiming live edge telemetry.

## Operational requirements

- Back up the mnm-postgres volume and test restores.
- Store database and JWT secrets only in Coolify.
- Configure monitoring and alerting for API health, database availability, disk use,
  certificate expiry, and backup freshness before production customer onboarding.
- The current API JWT is held in browser memory; a same-origin BFF/HttpOnly refresh
  session is a separate security hardening task.
