#!/bin/bash
# Livepatch Agent Installer
# Installs the agent script and configures a cron job to run every 5 minutes.
#
# Usage:
#   sudo bash install.sh --server-url http://livepatch-manager:8008 [--interval 5]

set -euo pipefail

INSTALL_DIR="/opt/livepatch-agent"
AGENT_SCRIPT="livepatch-agent.py"
CRON_FILE="/etc/cron.d/livepatch-agent"

SERVER_URL=""
INTERVAL=5

while [[ $# -gt 0 ]]; do
    case $1 in
        --server-url) SERVER_URL="$2"; shift 2 ;;
        --interval) INTERVAL="$2"; shift 2 ;;
        *) echo "Unknown option: $1"; exit 1 ;;
    esac
done

if [[ -z "$SERVER_URL" ]]; then
    echo "ERROR: --server-url is required"
    echo "Usage: sudo bash install.sh --server-url http://livepatch-manager:8008"
    exit 1
fi

if [[ $EUID -ne 0 ]]; then
    echo "ERROR: This script must be run as root"
    exit 1
fi

echo "[install] Creating installation directory: $INSTALL_DIR"
mkdir -p "$INSTALL_DIR"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
echo "[install] Copying agent script..."
cp "$SCRIPT_DIR/$AGENT_SCRIPT" "$INSTALL_DIR/$AGENT_SCRIPT"
chmod +x "$INSTALL_DIR/$AGENT_SCRIPT"

echo "[install] Checking Python3 availability..."
if ! command -v python3 &>/dev/null; then
    echo "ERROR: python3 is required but not installed"
    exit 1
fi

echo "[install] Writing config..."
cat > "$INSTALL_DIR/config" <<EOF
SERVER_URL=$SERVER_URL
INTERVAL=$INTERVAL
EOF

echo "[install] Setting up cron job (every $INTERVAL minutes)..."
cat > "$CRON_FILE" <<EOF
# Livepatch Agent - reports system status to Livepatch Manager
*/$INTERVAL * * * * root /usr/bin/python3 $INSTALL_DIR/$AGENT_SCRIPT --server-url $SERVER_URL >> /var/log/livepatch-agent.log 2>&1
EOF

chmod 644 "$CRON_FILE"

echo "[install] Creating log file..."
touch /var/log/livepatch-agent.log

echo "[install] Running initial report..."
python3 "$INSTALL_DIR/$AGENT_SCRIPT" --server-url "$SERVER_URL" || echo "[install] Initial report failed (server may not be reachable yet)"

echo ""
echo "========================================="
echo "  Livepatch Agent installed successfully"
echo "========================================="
echo "  Install dir:  $INSTALL_DIR"
echo "  Server URL:   $SERVER_URL"
echo "  Interval:     every $INTERVAL minutes"
echo "  Log file:     /var/log/livepatch-agent.log"
echo "  Cron file:    $CRON_FILE"
echo ""
echo "  To uninstall: rm -rf $INSTALL_DIR $CRON_FILE"
echo "========================================="
