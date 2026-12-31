# MNM identity and client-account architecture

**Status:** Approved architecture; implementation pending in a dedicated migration PR  
**Decision:** Replace tenant/membership multi-tenancy with global users and first-class client accounts.

## 1. Domain model

MNM has two first-class identity/domain concepts:

- **User** is a human login identity. Email is globally unique. Passwords remain Argon2id-hashed.
- **Client** is a WISP/customer organization managed by MNM. A client owns its sites, edge connectors, devices, and telemetry.

There is no Tenant domain concept, tenant registration, tenant slug, tenant context, or Membership join model in the target application.

### User assignment

A user has one of these system roles:

| Role | Client assignment | Scope |
| --- | --- | --- |
| `global_admin` | none | Platform-wide administration |
| `client_admin` | required | Full administration of one client |
| `operator` | required | Operate assigned client's network resources |
| `viewer` | required | Read-only access to assigned client's resources |

A user is either a Global Admin or belongs directly to exactly one Client. Client switching and multi-client memberships are intentionally out of scope.

## 2. Authorization boundaries

- Global Admin can create, suspend, and inspect all clients; create, disable, and assign users; and access client resources for support.
- Client Admin can manage users belonging to the same client and manage that client's sites, connectors, and devices.
- Operator and Viewer permissions remain capability-limited and are enforced by API guards, not merely hidden in the UI.
- Every client-owned query is scoped by the authenticated user's `clientId`. Global Admin access to a client must use an explicit client selector/route parameter and must be audited.
- Connector identity remains bound to a single client and site. Telemetry ingestion derives the client from the registered connector/device relationship; it must not trust a client ID supplied by an edge payload.

## 3. Authentication contract

- Login: `POST /api/auth/login` with `email` and `password`; no tenant slug.
- JWT claims: `sub`, `role`, and `clientId` (null only for Global Admin).
- Authenticated context: `GET /api/auth/me`.
- Public self-service registration is removed. Client accounts and users are provisioned by authorized administrators.
- Global Admin bootstrap is an explicit, one-time administrative command using externally supplied credentials/secrets. No default password, hardcoded credential, or automatic public bootstrap endpoint is allowed.

## 4. Target relational model

- `clients`: id, name, unique code/slug, status, timestamps.
- `users`: id, email, password_hash, role, nullable client_id, status, timestamps.
- `sites`, `edge_connectors`, `connector_enrollment_tokens`, `network_devices`, and `telemetry_samples`: replace `tenant_id` with `client_id` and reference `clients`.
- `audit_events`: nullable `client_id`, nullable actor user, action, IP, timestamp. Platform-wide events may have no client.
- Remove `tenants` and `memberships` after all data has been backfilled and all application code has moved to the new contract.

## 5. Data-preserving migration

The migration must preserve all existing customer data and relationships:

1. Create one Client for each existing Tenant, preserving tenant ID as the client ID and tenant name/slug/status.
2. Add `client_id` to all client-owned tables and backfill it from the old `tenant_id`.
3. Convert each existing membership to a direct user assignment. If a user belongs to more than one tenant, stop and report the conflicting account for explicit reconciliation; never silently choose one or merge identities.
4. Map existing `admin`, `operator`, and `viewer` roles to `client_admin`, `operator`, and `viewer`.
5. Preserve connector IDs, enrollment token digests/expiry/consumption, device IDs, telemetry samples, audit history, timestamps, and foreign-key relationships.
6. Validate row counts, nullability, unique constraints, and referential integrity before dropping legacy tenant/membership structures.
7. Implement and test both upgrade and rollback behavior on SQLite and PostgreSQL. Production rollout requires a verified backup and explicit deployment approval.

If multi-tenant user memberships exist, the migration must fail safely with a report and leave the source data intact until an administrator resolves those users.

## 6. API and UI scope

The full-stack implementation includes:

- Global Admin dashboard and Clients management (list, create, edit, suspend).
- Client-scoped Users management (create, assign role, disable).
- Login without tenant selection; no public sign-up screen.
- Client context and role-aware navigation.
- Client-scoped sites, connectors, devices, and telemetry pages.
- API authorization and tenant-free DTOs, services, JWT claims, audit events, tests, and documentation.

## 7. Delivery constraints

- Implement on a feature branch and submit a pull request; do not edit `main` directly.
- SQLite remains the development default; PostgreSQL remains the production default.
- CI must exercise migration portability, API authorization, and frontend flows.
- No production database migration, Coolify configuration change, or deployment is authorized by this architecture approval.
