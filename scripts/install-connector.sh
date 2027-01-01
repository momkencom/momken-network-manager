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
its SHA-256 checksum before installing. It prompts for the one-time enrollment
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
if [[ -z "$API_URL" || "$API_URL" != https://* ]]; then
  echo "--api-url must be an HTTPS API base URL ending in /api." >&2
  exit 2
fi
API_URL="${API_URL%/}"
if [[ "$API_URL" != */api ]]; then
  echo "--api-url must end in /api." >&2
  exit 2
fi
for command in curl tar sha256sum install uname python3; do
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

PAYLOAD="$(MNM_BOOTSTRAP_TOKEN="$BOOTSTRAP_TOKEN" MNM_AGENT_VERSION="$VERSION" python3 -c 'import json,os; print(json.dumps({"bootstrapToken":os.environ["MNM_BOOTSTRAP_TOKEN"],"agentVersion":os.environ["MNM_AGENT_VERSION"]}))')"
RESPONSE="$(curl -fsS --retry 2 --retry-delay 1 -H 'Content-Type: application/json' -d "$PAYLOAD" "$API_URL/edge/enroll")"
unset BOOTSTRAP_TOKEN PAYLOAD MNM_BOOTSTRAP_TOKEN

CONNECTOR_ID="$(printf '%s' "$RESPONSE" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("connectorId",""))')"
STATUS="$(printf '%s' "$RESPONSE" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("status",""))')"
[[ -n "$CONNECTOR_ID" && "$STATUS" == "awaiting_certificate" ]] || {
  echo "Enrollment was not accepted in the expected pending-certificate state." >&2
  exit 1
}

install -d -m 0750 /etc/mnm-connector
printf 'MNM_CONNECTOR_ID=%s\nMNM_AGENT_VERSION=%s\nMNM_API_URL=%s\nMNM_ENROLLMENT_STATUS=awaiting_certificate\n' \
  "$CONNECTOR_ID" "$VERSION" "$API_URL" > /etc/mnm-connector/connector.env
chmod 0600 /etc/mnm-connector/connector.env
printf 'Installed MNM Connector %s (%s).\n' "$VERSION" "$ARCH"
printf 'Connector ID: %s\n' "$CONNECTOR_ID"
echo "Enrollment accepted. The connector is awaiting CA-issued client credentials."
echo "No MQTT connection is active yet; do not mark this connector operational."
