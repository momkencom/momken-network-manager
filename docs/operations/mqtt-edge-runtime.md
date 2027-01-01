# MQTT edge runtime

The Go connector can establish an outbound-only MQTT 3.1.1 session over TLS using a client certificate. Configure:

- `MQTT_BROKER_URL=mqtts://broker.example:8883`
- `MQTT_CONNECTOR_ID=<connector UUID>`
- `MQTT_CA_FILE=/path/to/connector-issuer-ca-chain.pem` (validates the client certificate chain).\n- Optional `MQTT_SERVER_CA_FILE=/path/to/private-broker-ca.pem` (otherwise the system trust store validates the broker).
- `MQTT_CERT_FILE=/path/to/connector-cert.pem`
- `MQTT_KEY_FILE=/path/to/connector-key.pem`

The client validates its own issued certificate chain against the connector issuer CA and validates the broker TLS certificate against `MQTT_SERVER_CA_FILE` or the host system trust store. It also validates the connector identity: certificate CN must equal the configured connector ID and the URI SAN must equal `spiffe://mnm/connectors/<connector-id>`. The TLS client certificate and private key remain on the edge host.

After MQTT CONNACK, the connector publishes QoS 0 heartbeats to `mnm/connectors/<id>/telemetry/heartbeat` and online status to `mnm/connectors/<id>/status`. Client ID is the connector UUID. Reconnect uses exponential backoff capped at 60 seconds with 80–120% jitter. No inbound command topics are subscribed to and no remote command execution is implemented.

MQTT is disabled when `MQTT_BROKER_URL` is unset. When enabled, all four MQTT environment settings are mandatory. Use only the production TLS listener with mTLS and the connector-specific ACL; never expose the anonymous development listener to the internet.

This runtime is an initial MQTT transport implementation. Broker ACL enforcement, certificate revocation/rotation propagation, and a live broker interoperability test remain deployment verification items; do not treat a successful local TLS handshake as proof of production connectivity.
