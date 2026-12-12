#!/usr/bin/env bash
# Runs each time the codespace starts: database, API, reminder worker and web app.
# Logs: /tmp/estatehq-backend.log and /tmp/estatehq-web.log
set -euo pipefail
cd "$(dirname "$0")/.."

# Password links sent to new users must point at this codespace's address.
if [[ -n "${CODESPACE_NAME:-}" ]]; then
  export FRONTEND_URL="https://${CODESPACE_NAME}-5173.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"
fi

setsid nohup python backend/scripts/dev.py > /tmp/estatehq-backend.log 2>&1 < /dev/null &
setsid nohup npm run dev --prefix frontend > /tmp/estatehq-web.log 2>&1 < /dev/null &

for _ in $(seq 120); do
  if curl -sf http://127.0.0.1:8000/api/health > /dev/null; then
    echo "estateHQ is running. Open the Ports tab and click the globe next to 5173."
    exit 0
  fi
  sleep 1
done
echo "The backend did not start. See /tmp/estatehq-backend.log" >&2
exit 1
