# MQTT telemetry ingestion

The API ingestion worker is an MQTT subscriber and must connect with its own client certificate. Configure:

- `MQTT_INGESTION_URL=mqtts://broker.example:8883`
- `MQTT_INGESTION_CA_FILE`: trusted broker CA bundle.
- `MQTT_INGESTION_CERT_FILE`: API subscriber certificate.
- `MQTT_INGESTION_KEY_FILE`: API subscriber private key.
- Optional `MQTT_INGESTION_CLIENT_ID`.

The broker must require client certificates. The API subscriber certificate CN must be exactly `mnm-api-telemetry-ingestion`; the production ACL grants that identity read access only to `mnm/connectors/+/telemetry/#` (device telemetry and connector heartbeats). Connector certificates must be mapped to their UUID CN by the broker and may publish only to their own `mnm/connectors/<connector-id>/telemetry/#` namespace using the production ACL.

The ingestion service validates topic/envelope connector identity and bounded metric data, resolves an active connector and a device assigned to that connector within the same user/site, and inserts samples with a unique connector/device/sequence/metric key. Duplicate samples are ignored. Device last-seen/status is updated only when new samples are inserted. Authenticated connector heartbeats move a connector from `certificate_issued` to `active`; stale, out-of-order, or revoked-connector heartbeats are rejected.

MQTT ingestion is disabled when `MQTT_INGESTION_URL` is unset. Setting the URL without all three TLS files fails application startup rather than silently falling back to unauthenticated MQTT.

This code does not configure or deploy a broker, provision the API subscriber certificate, or prove a live mTLS connection. The Go connector currently publishes connector heartbeat/status only; device telemetry requires a collector and publisher implementation in a later phase.


## Connector liveness and certificate expiry

The API reconciles connector state when the authenticated account lists its connectors. A connector becomes `offline` when no authenticated heartbeat has been received within `CONNECTOR_HEARTBEAT_TIMEOUT_SECONDS` (default 90 seconds; accepted configuration range 30–3600). A certificate-issued connector that never sends its first heartbeat is also marked offline after the same timeout. Expired certificates move eligible connectors to `expired`; revoked connectors remain revoked. Telemetry ingestion and heartbeat transitions reject expired certificates and stale heartbeat sessions even before the next dashboard reconciliation. Device telemetry is accepted only while the connector's last authenticated heartbeat is within the configured timeout. A fresh, strictly newer heartbeat can recover an offline connector while its certificate remains valid.

## Certificate revocation enforcement at the broker

The API marks a connector `revoked` before attempting Vault revocation, invalidates all outstanding enrollment challenges, and persists `certificate_revocation_status=pending` until Vault confirms the serial-number revocation. The client-admin revoke endpoint is idempotent: repeat the request to retry a pending Vault operation. A successful Vault API response alone does not guarantee that an already-running Mosquitto listener rejects the certificate. Production Mosquitto must load the issuing CA's current CRL using `crlfile /run/secrets/mnm-client-ca.crl`. The deployment must securely refresh that PEM CRL from Vault PKI and reload/restart Mosquitto after updates; this repository does not run that secret-distribution or reload job. Keep the connector locally disabled and the revocation state pending until Vault confirms the revoke; do not report broker-side enforcement until the broker has loaded the updated CRL.
