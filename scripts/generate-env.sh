#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
if [[ -e .env ]]; then echo ".env already exists; refusing to overwrite" >&2; exit 1; fi
command -v openssl >/dev/null
tmp=$(mktemp .env.XXXXXX)
trap 'rm -f "$tmp"' EXIT
cat > "$tmp" <<EOF
VTT_DOMAIN=vtt.localzet.com
VTT_PUBLIC_URL=https://vtt.localzet.com
TRAEFIK_NETWORK=proxy
TRAEFIK_ENTRYPOINT=websecure
TRAEFIK_CERTRESOLVER=letsencrypt
GM_TOKEN=$(openssl rand -hex 32)
PLAYER_TOKEN=$(openssl rand -hex 32)
PLAYER_TOKENS_JSON='{"p1":"$(openssl rand -hex 32)","p2":"$(openssl rand -hex 32)","p3":"$(openssl rand -hex 32)","p4":"$(openssl rand -hex 32)","p5":"$(openssl rand -hex 32)","p6":"$(openssl rand -hex 32)"}'
DISPLAY_TOKEN=$(openssl rand -hex 32)
LOREFORGE_MCP_TOKEN=$(openssl rand -hex 32)
SURREAL_PASS=$(openssl rand -hex 32)
EOF
# Hard link is atomic and refuses to replace an existing .env.
ln "$tmp" .env
chmod 600 .env
echo "Created .env with independent secrets; edit Traefik settings before startup."
