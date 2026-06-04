#!/usr/bin/env bash
# Idea and script by Andreas Hagi (instagram.com/hagiandreas)
# Launcher untuk Linux / macOS
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: Node.js tidak ditemukan. Install dari https://nodejs.org"
  exit 1
fi

mkdir -p storage

PORT="$(node read-port.js 2>/dev/null || echo 8080)"
echo "Intranet Drop berjalan di:"
echo "  Lokal: http://127.0.0.1:${PORT}"
echo "  Admin: http://127.0.0.1:${PORT}/admin"
echo "  (Jangan tutup terminal ini saat dipakai.)"
echo

exec node server.js
