# MNM identity and customer-account ownership

**Status:** Approved architecture; implementation in progress  
**Decision:** A User account is the customer account. There is no separate Client or Tenant entity.

## 1. Domain model

- Each User represents one independent customer account.
- The customer account owns its own network resources directly.
- A user cannot belong to another user's account or access another user's resources.
- There is no Client table, Tenant domain, Membership join model, tenant slug, tenant context, or client-switching workflow.
- A platform global_admin is a privileged administrative user, not a customer account and does not own customer network resources.

## 2. Resource ownership

Customer-owned resources are scoped directly to the owning user:

| Resource | Ownership |
| --- | --- |
| Sites | user_id |
| Edge Connectors | user_id |
| Connector Enrollment Tokens | user_id (consistent with the owning connector) |
| Network Devices | user_id |
| Telemetry Samples | user_id, derived from the registered device/connector |
| Audit Events | user_id as the customer account owner; actor_user_id records the actor |

Ownership must be enforced in database-backed service queries and API authorization. Filtering only in the frontend is insufficient.

Edge connector identity is bound to its registered connector and site. Ingestion must derive ownership from the persisted connector/device relationship and must never trust a user_id supplied in an edge payload.

## 3. Roles and authorization

| Role | Account ownership | Scope |
| --- | --- | --- |
| global_admin | none | Platform-wide administration and audited support access |
| client_admin | the user's own account | Full management of that user's resources and account settings |
| operator | the user's own account | Operate resources allowed by capabilities |
| viewer | the user's own account | Read-only access to owned resources |

A customer user is associated with exactly one account: their own User identity. There is no user-to-client assignment. Global Admin is explicitly distinguished by role and must not be inferred merely because a user has no resource rows.

## 4. Authentication contract

- Login uses email and password only; no tenant slug or client selector.
- JWT claims: sub and role. No tenantId or clientId.
- global_admin receives platform-wide permissions from role-based guards.
- Customer roles are scoped to the authenticated sub user ID. There is no subordinate-user or shared-account membership model.
- Customer self-registration is disabled. Only Global Admin creates independent customer User accounts; customers do not create subordinate users or manage other accounts.
- Password hashes remain Argon2id; credentials are never stored in plaintext.

## 5. Data-preserving migration

The existing schema uses tenants and memberships. The migration to direct user ownership must preserve resource IDs and all non-ownership data.

1. Verify that each legacy Tenant maps to exactly one User and each User maps to exactly one legacy Tenant. If either side is ambiguous, abort before schema changes and report the conflicting IDs. Never choose a user or merge accounts automatically.
2. Add a direct user_id ownership column to Sites, Edge Connectors, Connector Enrollment Tokens, Network Devices, Telemetry Samples, and Audit Events.
3. Backfill ownership through the legacy Tenant-to-Membership-to-User relationship.
4. Map legacy membership roles: admin to client_admin, operator to operator, and viewer to viewer.
5. Preserve tenant IDs, user IDs, resource IDs, connector enrollment token hashes and expiry/consumption state, device IDs, telemetry records, audit history, and timestamps.
6. Validate row counts and that every customer-owned resource has exactly one owner before application code switches to user_id.
7. Keep legacy tenant columns/tables during the compatibility rollout. Remove them only after all services, API contracts, tests, and operational jobs have moved to direct user ownership.
8. Global Admin accounts with no legacy membership require explicit administrative classification; the migration must not silently infer or assign a customer account.

Both SQLite (development) and PostgreSQL (production) require migration coverage. Production migration requires a verified backup and separate deployment approval.

## 6. Full-stack implementation scope

- Email/password login without tenant selection.
- JWT and /auth/me response based on sub and role.
- Global Admin account administration and audited platform support access.
- Customer account settings and user-owned network resource management.
- Sites, connectors, enrollment tokens, devices, telemetry, and audit APIs scoped by user_id.
- Edge ingestion derives owner identity from database relationships.
- Arabic RTL responsive administration UI, tests, and API documentation.
- No separate Clients management screen or Client entity.

## 7. Delivery constraints

- Implement on feature branches and submit pull requests; do not edit main directly.
- SQLite is the development default; PostgreSQL is the production default.
- Do not merge or deploy without explicit approval.
