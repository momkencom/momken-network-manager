# Secure edge connectivity: onboarding foundation

## Site and connector lifecycle

- Sites belong to exactly one tenant; tenant-scoped queries always include the authenticated tenant ID.
- A connector belongs to one tenant and one site. Cross-tenant site references are rejected.
- Connector kinds currently include `linux_go` and `mikrotik_routeros`.
- Connector states: `pending_enrollment`, `awaiting_certificate`, `active`, and `revoked`.

## Bootstrap enrollment

1. A tenant administrator creates a connector and receives a cryptographically random, one-time bootstrap token.
2. Only the SHA-256 digest is persisted. The raw token is returned once and must be handled as a credential.
3. The token expires after 15 minutes by default; configure `CONNECTOR_ENROLLMENT_TTL_SECONDS` between 60 and 3600 seconds.
4. The public enrollment endpoint atomically claims the token, preventing replay under concurrent requests.
5. Successful bootstrap moves the connector to `awaiting_certificate`, not `active`.

Bootstrap acceptance is not proof of a trusted device identity. It does not grant MQTT access and must not be treated as mTLS authentication.

## Remaining trust requirements

- The connector must generate and retain its private key locally; private keys must never be uploaded.
- A certificate enrollment endpoint must validate a CSR and issue a short-lived client certificate from a CA whose private key is held outside the repository.
- The broker must require TLS client certificates and map certificate identity to a connector-specific ACL.
- Certificate rotation, revocation propagation, broker ACL enforcement, MQTT heartbeat and reconnect behavior remain pending.
- Production MQTT must not use the anonymous development listener in `infrastructure/mqtt/mosquitto.conf`.
- Remote commands remain out of scope until typed allow-listed operations, capability checks, approval policies and audit records exist.
