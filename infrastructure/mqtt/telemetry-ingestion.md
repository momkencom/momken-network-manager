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
