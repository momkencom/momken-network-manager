# Vault PKI setup contract for MNM

This document defines the minimum PKI role contract; it does not provision Vault or store secrets.

## API configuration

Set these values in the API deployment secret/configuration layer:

- `VAULT_ADDR=https://vault.example.internal`
- `VAULT_TOKEN`: narrowly scoped token with update permission only on the selected PKI sign endpoint.
- `VAULT_PKI_MOUNT=pki`
- `VAULT_PKI_ROLE=mnm-connectors`
- `CONNECTOR_CERT_TTL=720h`

Never put the Vault token in source control, frontend configuration, logs, or connector configuration.

## Required role constraints

Configure the Vault PKI role with:
- `allow_any_name=false`
- `allowed_domains` restricted to an internal controlled domain if DNS SANs are required; do not allow arbitrary names.
- `allowed_uri_sans` restricted to `spiffe://mnm/connectors/*` (or an equivalent exact namespace constraint supported by the deployed Vault version).
- `server_flag=false`, `client_flag=true`.
- A bounded maximum TTL no longer than the organization's connector certificate policy.
- Approved key algorithms and minimum key sizes.
- No permission to issue CA certificates.
- A dedicated issuer/mount and narrowly scoped signing token.

Vault must validate the CSR signature. The API overrides the certificate CN with the connector UUID and requests the corresponding SPIFFE URI SAN. Verify the issued certificate chain, CN, URI SAN, EKU, key usage and expiry in a deployment acceptance test before enabling the production broker.

## Mosquitto

Use `infrastructure/mqtt/mosquitto.production.conf` only with secrets mounted read-only at the documented paths. The certificate CN is the connector identity and maps to the ACL username. MQTT client IDs must be the connector UUID. The ACL permits writes only to that connector's telemetry/status topics and reads only from its command topic namespace.

The existing anonymous port 1883 listener is development-only and must not be internet exposed.
