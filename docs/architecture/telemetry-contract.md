# MNM Telemetry Contract

## Status

Version 1.0 defines the normalized edge-to-platform measurement envelope. It is a wire contract and validation library, not a claim that live collection or broker ingestion is deployed.

## Envelope

Each message contains:

- `schemaVersion`: currently `1.0`.
- `connectorId` and `deviceId`: UUID identifiers.
- `sequence`: monotonically increasing unsigned sequence per connector/device stream; zero is invalid.
- `observedAt`: RFC 3339 timestamp represented as a JSON string.
- `metrics`: 1–128 measurements.

Each metric contains a bounded name, `gauge` or `counter` kind, numeric value, unit, and optional bounded labels. The decoder rejects unknown JSON fields, trailing JSON values, malformed identities, unsupported schema versions, invalid timestamps, oversized payloads, and excessive metrics or labels.

## Security and ingestion invariants

The envelope is not an authentication credential. The receiver must derive connector identity from the authenticated mTLS client certificate (or a separately specified cryptographic identity mechanism), then require the envelope connector ID to match that identity. It must resolve the device through a tenant-scoped connector/device relationship; never trust a tenant ID supplied by the payload. The receiver must enforce per-connector topic ACLs, payload limits, rate limits, monotonic sequence/replay handling, and idempotent persistence before updating device liveness.

Do not expose an unauthenticated HTTP endpoint that accepts this envelope. MQTT broker ACLs and certificate identity must be enforced before ingestion. Certificate revocation and rotation status must be checked against the platform's current connector state.

## Metric naming

Use stable lowercase dotted names, for example:

- `system.cpu.utilization` — gauge, ratio (0–1).
- `system.memory.used_bytes` — gauge, bytes.
- `system.memory.total_bytes` — gauge, bytes.
- `interface.rx_bytes` — counter, bytes, with interface label.
- `interface.tx_bytes` — counter, bytes, with interface label.
- `system.uptime_seconds` — gauge, seconds.

Collectors must only emit metrics supported by the detected device model, firmware, protocol, and permissions. Missing measurements remain missing; do not synthesize values.

## Next implementation boundary

The next phase wires this contract into an authenticated MQTT consumer, tenant/device authorization, replay-safe persistence, retention, and real collectors. Until those components are integrated and tested against a broker using mTLS, the product must not label device measurements as live.
