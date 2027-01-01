# Momken Network Manager (MNM)

Vendor-agnostic cloud management for wireless Internet service providers (WISPs). MNM connects customer networks to the cloud through outbound, mutually authenticated edge connections, so sites behind NAT or CGNAT do not need public IP addresses or inbound port forwarding.

## Platform foundation

- **Web:** Vite, React 19, TypeScript, TanStack Router, Tailwind CSS v4 and the RTL-capable shadcn-admin UI foundation.
- **API:** NestJS modular monolith with TypeORM.
- **Identity:** Each User is one independent customer account. There is no separate Client, Tenant, Membership, organization switcher, or tenant slug. A user owns only their own sites, connectors, devices, telemetry, and audit events.
- **Roles:** `global_admin` manages platform customer accounts; `client_admin` manages the resources of their own account; `operator` operates permitted resources in their own account; `viewer` has read-only access to their own resources.
- **Authentication:** Email/password login only; JWT identity claims are `sub` and `role`. Customer self-registration is disabled. Global Admin provisions customer accounts.
- **Security:** Argon2id password hashing, short-lived JWT access tokens, database-backed role validation on each request, and server-side user ownership checks.
- **Edge onboarding:** User-owned sites and connectors, expiring one-time bootstrap tokens and replay-safe enrollment state.
- **Device inventory:** User-owned vendor-neutral device records, site/connector binding and explicit unknown status until real telemetry arrives.
- **Databases:** SQLite (better-sqlite3) is the zero-configuration development default; PostgreSQL is the production default. MySQL and MariaDB remain selectable providers.
- **Edge runtime:** Go connector skeleton with graceful shutdown and health endpoint.
- **Infrastructure:** Optional local PostgreSQL, Redis and MQTT services via Docker Compose.
- **CI:** GitHub Actions workspace checks, PostgreSQL migrations, tests, builds and Go race tests.

## Start locally

```sh
cp .env.example .env
pnpm install
pnpm --filter @mnm/api migration:run
```

Create the initial Global Admin explicitly after applying migrations:

```sh
# Set MNM_GLOBAL_ADMIN_EMAIL and MNM_GLOBAL_ADMIN_PASSWORD in .env first.
pnpm --filter @mnm/api seed:global-admin
```

Then start the API and web applications:

```sh
pnpm dev:api
pnpm dev:web
```

SQLite database file is created automatically at `apps/api/data/mnm.sqlite` when commands run from the API workspace. No database container is required for the default development setup. To use optional local infrastructure services, run `docker compose up -d postgres redis mqtt`.

To use PostgreSQL explicitly, set `DB_TYPE=postgres` and configure `DATABASE_URL`. Production defaults to PostgreSQL when `DB_TYPE` is not set. CI runs PostgreSQL migration checks alongside SQLite portability tests.

## API

All API routes below are prefixed with `/api`.

### Authentication and account administration

- `POST /auth/login` — public email/password login.
- `GET /auth/me` — current authenticated account.
- `PATCH /auth/me/password` — change the current account password.
- `GET /auth/users` — list customer accounts (Global Admin only).
- `POST /auth/users` — create a customer account (Global Admin only; role may be `client_admin`, `operator`, or `viewer`).
- `PATCH /auth/users/:id/status` — enable or disable a customer account (Global Admin only).

There is no public registration endpoint. Global Admin is bootstrapped through the explicit seed command; the seed refuses to elevate an existing non-admin account.

### Customer-owned network resources

- `POST /sites` — create a site (`client_admin` or `operator`).
- `GET /sites` — list only the authenticated user's sites.
- `POST /sites/connectors` — register a connector (`client_admin` only; returns a one-time bootstrap token).
- `GET /edge/connectors` — list only the authenticated user's connectors.
- `POST /edge/enroll` — redeem a bootstrap token (public, one-time token; returns a short-lived certificate challenge).
- `POST /edge/certificates/enroll` — submit a device-generated CSR and exchange the one-time certificate challenge for a Vault-issued client certificate.
- `POST /edge/connectors/:id/certificate-challenge` — issue a replacement short-lived certificate challenge for an owned connector still awaiting its first certificate (`client_admin` only; available 30 seconds after a claimed challenge).
- `POST /edge/connectors/:id/revoke` — revoke an owned connector (`client_admin` only).
- `GET /devices` — list only the authenticated user's devices (optional `siteId` query).
- `POST /devices` — register a device (`client_admin` or `operator`).
- `GET /devices/:deviceId/telemetry` — read telemetry for an owned device.

The API scopes each resource query by `user_id`; hiding controls in the frontend is not an authorization boundary. Telemetry ownership is derived from the persisted connector/device relationship, never from a user identifier supplied in an edge payload.

Device vendors: `mikrotik`, `ubiquiti`, `tp_link`, `totolink`, `generic_snmp`. New devices remain unknown until real observations arrive; the inventory API does not accept device credentials.

Connector enrollment JSON: `bootstrapToken` and optional `agentVersion`. Site creation JSON: `name`, `slug`, optional `location`. Connector creation JSON: `name`, `siteId`, `kind` (`linux_go` or `mikrotik_routeros`).

## Install a Linux connector agent

1. Create a site, then register a **Linux / Go** connector from the Arabic dashboard.
2. Copy the one-time enrollment token immediately; it is displayed only once and expires.
3. On the Linux host (systemd required; Ubuntu/Debian and other systemd distributions), run the installer command shown in the dashboard. It supports Linux `amd64` and `arm64`.
4. The installer downloads the selected GitHub Release binary, verifies its published SHA-256 checksum, installs a restricted `mnm-connector` system user and hardened systemd unit, then redeems the token over HTTPS. The token is entered through a hidden prompt and is not stored in the environment file.
5. Check the service with `systemctl status mnm-connector` and its local health endpoint at `http://127.0.0.1:8081/healthz` (process liveness, bound to loopback only) and `http://127.0.0.1:8081/readyz` (HTTP 200 only after MQTT CONNACK; HTTP 503 while awaiting certificates, connecting, or disconnected).

The installer creates the connector's RSA private key locally with restrictive permissions, submits only its CSR, and redeems a separate 10-minute certificate challenge. The API atomically claims that challenge before contacting Vault, preventing concurrent requests from obtaining multiple certificates. If signing fails after the claim, wait at least 30 seconds and have a `client_admin` call `POST /api/edge/connectors/{connectorId}/certificate-challenge` with the account JWT to obtain a replacement challenge. Update only the `certificateToken` value in `/etc/mnm-connector/certs/enrollment.json` (root-only, mode 0600), keep the existing private key and CSR, then rerun the installer; it resumes using the same local keypair. If the challenge expires before it is claimed, request a replacement the same way. Do not delete the local key unless you are intentionally rotating the connector identity. The API signs through HashiCorp Vault PKI; the Vault token is never sent to the agent. The API validates PKCS#10 proof-of-possession and the returned leaf certificate against a separately configured trusted root before storing or returning it. Configure `MNM_VAULT_PKI_ROOT_CA_PEM_BASE64` with the base64-encoded PEM root CA; the API runtime requires the OpenSSL executable for CSR signature and certificate-purpose verification. Configure the API with `MNM_VAULT_ADDR` (HTTPS), `MNM_VAULT_TOKEN` (policy limited to the configured PKI role's sign endpoint), `MNM_VAULT_PKI_MOUNT`, `MNM_VAULT_PKI_ROLE`, `MNM_CONNECTOR_CERT_TTL`, and `MNM_MQTT_BROKER_URL` (must use `mqtts://`). Optionally set `MNM_MQTT_SERVER_CA_PEM_BASE64` to the base64-encoded PEM trust bundle when the broker uses a private TLS CA; otherwise the Go agent uses the host's system trust store for the broker certificate. The client issuer chain and broker server trust are deliberately separate.

Example Vault role (replace `mnm-pki` with the configured mount):
```sh
vault secrets enable -path=mnm-pki pki
vault write mnm-pki/roles/mnm-connectors \
  allow_any_name=true \
  allowed_uri_sans="spiffe://mnm/connectors/*" \
  client_flag=true server_flag=false \
  key_type=rsa key_bits=3072 max_ttl=8760h
vault policy write mnm-connector-signer - <<'POLICY'
path "mnm-pki/sign/mnm-connectors" {
  capabilities = ["update"]
}
POLICY
```

Use a dedicated Vault token with only that policy. The broker must trust the issuing CA and enforce per-connector ACLs on `mnm/connectors/{connectorId}/#`; the API ingestion certificate CN must be `mnm-api-telemetry-ingestion` and its ACL must permit reading connector telemetry topics. The dashboard changes to active only after the API receives a fresh, authenticated MQTT heartbeat; certificate issuance alone does not mark the agent online. Do not expose the agent's loopback-only health endpoints publicly. The release workflow publishes Linux `amd64` and `arm64` archives plus `SHA256SUMS` when a `v*.*.*` tag is pushed. A checksum detects archive corruption; it is not a cryptographic release signature.

## Legacy data migration

The ownership migration preserves existing IDs and non-ownership data while adding direct `user_id` ownership. It refuses to run if a legacy Tenant does not map to exactly one User or a User maps to multiple Tenants. Legacy `tenant_id` columns and tables remain during the compatibility rollout; remove them only after every runtime consumer and operational job has moved to direct user ownership. Do not run a production migration without a verified backup and separate deployment approval.

## Security boundary

Bootstrap tokens are stored only as SHA-256 digests, expire, and are atomically single-use. Redeeming one leaves the connector in `awaiting_certificate`; it does not establish a trusted connector identity or permit MQTT access. Production onboarding still requires an operational Vault PKI mount and broker-side per-connector ACL enforcement. Automated certificate renewal, broker ACL provisioning/revocation propagation and real NAT/CGNAT connectivity tests remain outstanding.
