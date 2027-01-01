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

The installer downloads a signed-official GitHub release archive and verifies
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
for command in curl tar sha256sum install uname python3 useradd id; do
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

if [[ -z "$BOOTSTRAP_TOKEN" ]]; then
  read -r -s -p "Paste the one-time MNM enrollment token: " BOOTSTRAP_TOKEN
  printf '\n'
fi
[[ -n "$BOOTSTRAP_TOKEN" ]] || { echo "Enrollment token is required." >&2; exit 1; }

PAYLOAD="$(printf '%s\\n%s' "$BOOTSTRAP_TOKEN" "$VERSION" | python3 -c 'import json,sys; token,version=sys.stdin.read().splitlines(); print(json.dumps({"bootstrapToken":token,"agentVersion":version}))')"
RESPONSE="$(printf '%s' "$PAYLOAD" | curl -fsS --retry 2 --retry-delay 1 -H 'Content-Type: application/json' -d @- "$API_URL/edge/enroll")"
unset BOOTSTRAP_TOKEN PAYLOAD MNM_BOOTSTRAP_TOKEN

CONNECTOR_ID="$(printf '%s' "$RESPONSE" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("connectorId",""))')"
STATUS="$(printf '%s' "$RESPONSE" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("status",""))')"
[[ -n "$CONNECTOR_ID" && "$STATUS" == "awaiting_certificate" ]] || {
  echo "Enrollment was not accepted in the expected pending-certificate state." >&2
  exit 1
}

[[ "$CONNECTOR_ID" =~ ^[a-fA-F0-9-]{36}$ ]] || { echo "API returned an invalid connector ID." >&2; exit 1; }
if ! command -v systemctl >/dev/null 2>&1; then
  echo "systemd is required to register the connector service." >&2
  exit 1
fi
if ! id mnm-connector >/dev/null 2>&1; then
  useradd --system --home-dir /var/lib/mnm-connector --create-home --shell /usr/sbin/nologin mnm-connector
fi
install -d -o root -g mnm-connector -m 0750 /etc/mnm-connector
install -d -o root -g mnm-connector -m 0750 /etc/mnm-connector/certs
install -d -o mnm-connector -g mnm-connector -m 0750 /var/lib/mnm-connector
printf 'MNM_CONNECTOR_ID=%s\\nMQTT_CONNECTOR_ID=%s\\nMNM_AGENT_VERSION=%s\\nMNM_API_URL=%s\\nMNM_ENROLLMENT_STATUS=awaiting_certificate\\nPORT=8081\\n' \\
  "$CONNECTOR_ID" "$CONNECTOR_ID" "$VERSION" "$API_URL" > /etc/mnm-connector/connector.env
chown root:mnm-connector /etc/mnm-connector/connector.env
chmod 0640 /etc/mnm-connector/connector.env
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
printf 'Installed MNM Connector %s (%s).\\n' "$VERSION" "$ARCH"
printf 'Connector ID: %s\\n' "$CONNECTOR_ID"
echo "systemd service: active (local health endpoint only until certificates are issued)."
echo "Enrollment accepted. The connector is awaiting CA-issued client credentials."
echo "MQTT is not connected yet; do not mark this connector operational."
