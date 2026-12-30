# MNM production deployment (Coolify)

This Compose stack runs the Vite/React dashboard served by Nginx, the NestJS API,
PostgreSQL, and Redis. The browser uses the same origin for API requests: Nginx
proxies `/api/*` to the private API service. PostgreSQL, Redis, and the API have
no published host ports.

## Coolify application

1. Use the existing Coolify project "Momken Network Manager" and its "production" environment.
2. Create or update the Docker Compose application from https://github.com/momkencom/momken-network-manager.
3. Select the main branch after the deployment changes have been reviewed and merged.
4. Set Base Directory to `/deploy` and Docker Compose Location to `/compose.production.yaml`.
5. Configure `https://mnm.momken.com` for the Compose service `web`, **target port 80**.
   The web container runs Nginx on port 80 and the Compose service exposes port 80.
   Do not configure port 3000: that port is not listening in the production web image
   and will cause the reverse proxy to return HTTP 502.
6. Point the DNS A/AAAA record for `mnm.momken.com` to the Coolify server. DNS is not changed by this repository.

## Secrets and runtime configuration

Coolify generates and stores the database, Redis, and JWT secrets through its
built-in `SERVICE_USER_*` and `SERVICE_PASSWORD_64_*` variables. The Compose file
references these variables in both the backing services and the API; do not
replace them with committed literals.

`JWT_ACCESS_TOKEN_TTL` is optional and defaults to 900 seconds.

Do not expose PostgreSQL, Redis, or the API directly to the public Internet. The API
runs database migrations before starting the HTTP listener. PostgreSQL and Redis
data are persisted in named volumes.

## Edge connectivity prerequisites

This initial web/API stack does not enable the public MQTT listener or Vault PKI.
Do not set `MQTT_INGESTION_URL` until the broker, broker server certificate,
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
