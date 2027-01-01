#!/usr/bin/env bash
set -Eeuo pipefail

REPOSITORY="momkencom/momken-network-manager"
API_URL=""
VERSION="latest"
BOOTSTRAP_TOKEN="${MNM_BOOTSTRAP_TOKEN:-}"

usage() {
  cat <<'EOF'
MNM Connector installer

Usage:
  sudo bash install-connector.sh --api-url https://mnm.example.com/api [--version v1.2.3]

The installer downloads a GitHub release archive and verifies
its published SHA-256 checksum before installing. It prompts for the one-time enrollment
token without echoing it; the token is never written to disk.
EOF
}

while (($#)); do
  case "$1" in
    --api-url) API_URL="${2:?missing API URL}"; shift 2 ;;
    --version) VERSION="${2:?missing version}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
done

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this installer with sudo/root." >&2
  exit 1
fi
if [[ ! "$API_URL" =~ ^https://[A-Za-z0-9.-]+(:[0-9]{1,5})?/api$ ]]; then
  echo "--api-url must be https://host[:port]/api." >&2
  exit 2
fi
for command in curl tar sha256sum install uname python3 useradd id openssl; do
  command -v "$command" >/dev/null 2>&1 || { echo "Missing required command: $command" >&2; exit 1; }
done

OS="$(uname -s)"
ARCH="$(uname -m)"
[[ "$OS" == "Linux" ]] || { echo "Only Linux is supported by this release." >&2; exit 1; }
case "$ARCH" in
  x86_64|amd64) ASSET="mnm-connector-linux-amd64.tar.gz" ;;
  aarch64|arm64) ASSET="mnm-connector-linux-arm64.tar.gz" ;;
  *) echo "Unsupported CPU architecture: $ARCH" >&2; exit 1 ;;
esac

if [[ "$VERSION" == "latest" ]]; then
  RELEASE_URL="https://api.github.com/repos/$REPOSITORY/releases/latest"
  VERSION="$(curl -fsSL "$RELEASE_URL" | python3 -c 'import json,sys; print(json.load(sys.stdin)["tag_name"])')"
fi
[[ "$VERSION" =~ ^v[0-9]+\.[0-9]+\.[0-9]+([.-][A-Za-z0-9.-]+)?$ ]] || { echo "Invalid release version." >&2; exit 1; }

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT
BASE_URL="https://github.com/$REPOSITORY/releases/download/$VERSION"
curl -fsSL "$BASE_URL/$ASSET" -o "$TMP_DIR/$ASSET"
curl -fsSL "$BASE_URL/SHA256SUMS" -o "$TMP_DIR/SHA256SUMS"
(
  cd "$TMP_DIR"
  grep -E "^[a-f0-9]{64}  $ASSET$" SHA256SUMS > selected.sha256 || { echo "Release checksum entry missing." >&2; exit 1; }
  sha256sum --check selected.sha256
)
tar -xzf "$TMP_DIR/$ASSET" -C "$TMP_DIR"
[[ -f "$TMP_DIR/mnm-connector" ]] || { echo "Release archive is missing mnm-connector." >&2; exit 1; }
install -D -m 0755 "$TMP_DIR/mnm-connector" /usr/local/bin/mnm-connector

if ! command -v systemctl >/dev/null 2>&1; then
  echo "systemd is required to register the connector service." >&2
  exit 1
fi
if ! id mnm-connector >/dev/null 2>&1; then
  useradd --system --user-group --home-dir /var/lib/mnm-connector --create-home --shell /usr/sbin/nologin mnm-connector
fi
install -d -o root -g mnm-connector -m 0750 /etc/mnm-connector
install -d -o root -g mnm-connector -m 0750 /etc/mnm-connector/certs
install -d -o mnm-connector -g mnm-connector -m 0750 /var/lib/mnm-connector

umask 077
ENROLLMENT_FILE="/etc/mnm-connector/certs/enrollment.json"
if [[ -s "$ENROLLMENT_FILE" ]]; then
  echo "Resuming pending certificate enrollment for this connector."
  CONNECTOR_ID="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["connectorId"])' "$ENROLLMENT_FILE")"
  CERTIFICATE_TOKEN="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["certificateToken"])' "$ENROLLMENT_FILE")"
else
  if [[ -z "$BOOTSTRAP_TOKEN" ]]; then
    read -r -s -p "Paste the one-time MNM enrollment token: " BOOTSTRAP_TOKEN
    printf '\n'
  fi
  [[ -n "$BOOTSTRAP_TOKEN" ]] || { echo "Enrollment token is required." >&2; exit 1; }
  PAYLOAD="$(printf '%s\n%s' "$BOOTSTRAP_TOKEN" "$VERSION" | python3 -c 'import json,sys; token,version=sys.stdin.read().splitlines(); print(json.dumps({"bootstrapToken":token,"agentVersion":version}))')"
  RESPONSE="$(printf '%s' "$PAYLOAD" | curl -fsS --retry 2 --retry-delay 1 -H 'Content-Type: application/json' -d @- "$API_URL/edge/enroll")"
  unset BOOTSTRAP_TOKEN PAYLOAD MNM_BOOTSTRAP_TOKEN
  CONNECTOR_ID="$(printf '%s' "$RESPONSE" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("connectorId",""))')"
  STATUS="$(printf '%s' "$RESPONSE" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("status",""))')"
  CERTIFICATE_TOKEN="$(printf '%s' "$RESPONSE" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("certificateToken",""))')"
  [[ "$STATUS" == "awaiting_certificate" ]] || { echo "Bootstrap enrollment was not accepted." >&2; exit 1; }
  printf '%s' "$RESPONSE" | python3 -c 'import json,sys; d=json.load(sys.stdin); json.dump({"connectorId":d["connectorId"],"certificateToken":d["certificateToken"]},open("/etc/mnm-connector/certs/enrollment.json","w"))'
  chmod 0600 "$ENROLLMENT_FILE"
  unset RESPONSE
fi
unset BOOTSTRAP_TOKEN MNM_BOOTSTRAP_TOKEN
[[ "$CONNECTOR_ID" =~ ^[a-fA-F0-9-]{36}$ ]] || { echo "API returned an invalid connector ID." >&2; exit 1; }
[[ "$CERTIFICATE_TOKEN" =~ ^[A-Za-z0-9_-]{40,128}$ ]] || { echo "Certificate challenge is invalid or expired; create a new connector enrollment." >&2; exit 1; }

# Generate and retain the CSR across retries; only the public CSR is sent to the API.
umask 077
if [[ ! -s /etc/mnm-connector/certs/client.key || ! -s /etc/mnm-connector/certs/client.csr ]]; then
  rm -f /etc/mnm-connector/certs/client.key /etc/mnm-connector/certs/client.csr
  openssl req -new -newkey rsa:3072 -nodes \
    -keyout /etc/mnm-connector/certs/client.key \
    -out /etc/mnm-connector/certs/client.csr \
    -subj "/CN=$CONNECTOR_ID" \
    -addext "subjectAltName=URI:spiffe://mnm/connectors/$CONNECTOR_ID"
fi
chown root:mnm-connector /etc/mnm-connector/certs/client.key /etc/mnm-connector/certs/client.csr
chmod 0640 /etc/mnm-connector/certs/client.key /etc/mnm-connector/certs/client.csr

CERTIFICATE_PAYLOAD="$(printf '%s\n' "$CERTIFICATE_TOKEN" "$(cat "/etc/mnm-connector/certs/client.csr")" | python3 -c 'import json,sys; token,csr=sys.stdin.read().split("\n",1); print(json.dumps({"certificateToken":token,"csr":csr}))')"
CERTIFICATE_RESPONSE="$(printf '%s' "$CERTIFICATE_PAYLOAD" | curl -fsS --retry 2 --retry-delay 1 -H 'Content-Type: application/json' -d @- "$API_URL/edge/certificates/enroll")"
unset CERTIFICATE_TOKEN CERTIFICATE_PAYLOAD RESPONSE BOOTSTRAP_TOKEN MNM_BOOTSTRAP_TOKEN

printf '%s' "$CERTIFICATE_RESPONSE" | python3 -c '
import json,sys
data=json.load(sys.stdin)
if not data.get("certificate") or not data.get("issuingCa") or not data.get("mqttBrokerUrl","").startswith("mqtts://"):
    raise SystemExit("Certificate authority response is incomplete or broker URL is not MQTT TLS.")
chain=data.get("caChain") or [data["issuingCa"]]
with open("/etc/mnm-connector/certs/client.crt","w") as f:
    f.write(data["certificate"] + "\n" + "\n".join(chain) + "\n")
with open("/etc/mnm-connector/certs/ca.pem","w") as f:
    f.write("\n".join(chain) + "\n")
server_ca_file=""
if data.get("mqttServerCa"):
    with open("/etc/mnm-connector/certs/broker-ca.pem","w") as f: f.write(data["mqttServerCa"])
    server_ca_file="/etc/mnm-connector/certs/broker-ca.pem"
with open("/etc/mnm-connector/connector.env","w") as f:
    f.write("MNM_CONNECTOR_ID=" + data["connectorId"] + "\n")
    f.write("MQTT_CONNECTOR_ID=" + data["connectorId"] + "\n")
    f.write("MNM_AGENT_VERSION=" + data.get("agentVersion","") + "\n")
    f.write("MQTT_BROKER_URL=" + data["mqttBrokerUrl"] + "\n")
    f.write("MQTT_CA_FILE=/etc/mnm-connector/certs/ca.pem\n")
    f.write("MQTT_SERVER_CA_FILE=" + server_ca_file + "\n")
    f.write("MQTT_CERT_FILE=/etc/mnm-connector/certs/client.crt\n")
    f.write("MQTT_KEY_FILE=/etc/mnm-connector/certs/client.key\n")
    f.write("PORT=8081\n")
'
unset CERTIFICATE_RESPONSE CERTIFICATE_TOKEN
rm -f "$ENROLLMENT_FILE" /etc/mnm-connector/certs/client.csr
chown root:mnm-connector /etc/mnm-connector/connector.env /etc/mnm-connector/certs/client.crt /etc/mnm-connector/certs/ca.pem
chmod 0640 /etc/mnm-connector/connector.env /etc/mnm-connector/certs/client.crt /etc/mnm-connector/certs/ca.pem
if [[ -f /etc/mnm-connector/certs/broker-ca.pem ]]; then
  chown root:mnm-connector /etc/mnm-connector/certs/broker-ca.pem
  chmod 0640 /etc/mnm-connector/certs/broker-ca.pem
fi

cat > /etc/systemd/system/mnm-connector.service <<'UNIT'
[Unit]
Description=Momken Network Manager Connector Agent
Wants=network-online.target
After=network-online.target

[Service]
Type=simple
User=mnm-connector
Group=mnm-connector
EnvironmentFile=/etc/mnm-connector/connector.env
ExecStart=/usr/local/bin/mnm-connector
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/var/lib/mnm-connector
CapabilityBoundingSet=
LockPersonality=true
MemoryDenyWriteExecute=true

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now mnm-connector.service
printf 'Installed MNM Connector %s (%s).\n' "$VERSION" "$ARCH"
printf 'Connector ID: %s\n' "$CONNECTOR_ID"
echo "Client key generated locally and stored with restricted permissions."
echo "Certificate issued by the configured Vault PKI authority."
echo "MQTT mTLS connection is starting; verify /readyz for actual readiness."
