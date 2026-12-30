# Tenant identity and access boundary

## Identity model

- A tenant represents one WISP organization.
- A user identity is global and has a unique normalized email.
- Membership binds a user to a tenant and carries the tenant-scoped role.
- Initial roles are `admin`, `operator`, and `viewer`.
- Tenant and user status, plus membership activation, are checked on every authenticated API request.

## Authentication

- Registration creates a tenant, its first user, an admin membership and an audit event in one database transaction.
- Login requires tenant slug, email and password. Email is trimmed and lower-cased before lookup.
- Passwords are hashed with Argon2id.
- Access tokens are signed with a deployment-provided secret and expire after 15 minutes by default.
- Refresh-token rotation, password recovery and MFA are not implemented yet.

## Authorization

- JWT authentication is global; only explicitly marked endpoints are public.
- Role metadata is checked by a global authorization guard.
- Tenant context is derived from a verified token and revalidated against the active membership row. Clients cannot choose a tenant by sending a tenant ID header.
- Every tenant-owned query added in future modules must include the authenticated tenant ID. Do not expose raw TypeORM repositories to controllers.

## Audit

Tenant registration and successful login are recorded in `audit_events`. Never log passwords, password hashes, bearer tokens or credential material.

## Operational requirements

- Apply schema changes with TypeORM migrations; `synchronize` remains disabled.
- Set a unique random `JWT_SECRET` of at least 32 characters in every environment.
- Terminate TLS at a trusted ingress. Do not expose the development broker listener.
- Before production onboarding, add rate limiting, refresh-token rotation/revocation, MFA, password recovery, session inventory, audit retention and security-event alerting.
