#!/usr/bin/env bash
set -euo pipefail
if [[ $# != 1 || ! "$1" =~ ^[a-z0-9][a-z0-9_.-]{2,39}$ ]]; then
  echo "Usage: bash scripts/reset-account-password.sh <username>" >&2; exit 1
fi
read -r -s -p "New password: " password
echo
read -r -s -p "Repeat password: " repeat
echo
if [[ "$password" != "$repeat" || ${#password} -lt 12 || ${#password} -gt 128 ]]; then
  echo "Passwords must match and contain 12–128 characters." >&2; exit 1
fi
# The new password travels over stdin, not an environment variable or argv.
# Support the compiled runtime and previously published source-based images.
if docker compose exec -T loreforge node -e 'process.exit(require("node:fs").existsSync("dist/account-admin.js")?0:1)'; then
  printf '%s\n' "$password" | docker compose exec -T loreforge node dist/account-admin.js "$1"
else
  printf '%s\n' "$password" | docker compose exec -T loreforge node --import tsx src/account-admin.ts "$1"
fi
unset password repeat
