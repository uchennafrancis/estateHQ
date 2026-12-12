#!/usr/bin/env bash
# Runs once, when the codespace is created: installs the backend and web app.
set -euo pipefail
cd "$(dirname "$0")/.."
python -m pip install --user --quiet -r backend/requirements-dev.txt
npm ci --prefix frontend --no-audit --no-fund
