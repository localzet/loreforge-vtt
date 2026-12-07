#!/usr/bin/env bash
# Disposable CI-only exercise of the actual graph backup/restore scripts.
set -euo pipefail
umask 077
[[ "${LOREFORGE_DISPOSABLE_GRAPH_RECOVERY_TEST:-}" == yes ]] || { echo "Disposable graph recovery test opt-in required" >&2; exit 1; }
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
prefix="lf-graph-recovery-$(openssl rand -hex 6)"
export COMPOSE_PROJECT_NAME="$prefix"
export TRAEFIK_NETWORK="$prefix-proxy" VTT_DOMAIN=localhost
export GM_TOKEN=$(openssl rand -hex 32) PLAYER_TOKEN=$(openssl rand -hex 32)
export DISPLAY_TOKEN=$(openssl rand -hex 32) LOREFORGE_MCP_TOKEN=$(openssl rand -hex 32)
export SURREAL_PASS=$(openssl rand -hex 32) PLAYER_TOKENS_JSON='' VTT_CAMPAIGNS_JSON=''
export LF_TEST_IMAGE="${1:?candidate image}"
# Test only the two explicitly supported source versions on disposable volumes.
export LF_SOURCE_GRAPH="${2:-v3.3.5}"
case "$LF_SOURCE_GRAPH" in v3.2.6|v3.3.5) ;; *) echo "Unsupported test source version" >&2; exit 2;; esac
appvol="$prefix-restored-app"; graphvol="$prefix-restored-graph"
base=(docker compose -f compose.yaml -f compose.graph.yaml -f "$tmp/test.yaml")
restored=(docker compose -p "$prefix-restored" -f compose.yaml -f compose.graph.yaml -f "$tmp/test.yaml" -f "$tmp/restored.yaml")
cleanup(){
 "${base[@]}" logs --tail 80 loreforge surreal graph-volume-init >&2 || true
 "${restored[@]}" logs --tail 80 loreforge surreal graph-volume-init >&2 || true
 "${restored[@]}" down >/dev/null 2>&1 || true
 "${base[@]}" down -v >/dev/null 2>&1 || true
 docker volume rm "$appvol" "$graphvol" >/dev/null 2>&1 || true
 docker network rm "$TRAEFIK_NETWORK" >/dev/null 2>&1 || true
 rm -rf "$tmp"
}
cat > "$tmp/test.yaml" <<'YAML'
services:
  loreforge:
    image: ${LF_TEST_IMAGE}
    ports:
      - "127.0.0.1:3193:3000"
    environment:
      VTT_PUBLIC_URL: http://127.0.0.1:3193
    labels:
      traefik.enable: "false"
  surreal:
    image: surrealdb/surrealdb:${LF_SOURCE_GRAPH}
YAML
cat > "$tmp/restored.yaml" <<YAML
services:
  surreal:
    image: surrealdb/surrealdb:v3.3.5
volumes:
  loreforge-data:
    external: true
    name: $appvol
  surreal-data:
    external: true
    name: $graphvol
YAML
trap cleanup EXIT
docker network create "$TRAEFIK_NETWORK" >/dev/null
url=http://127.0.0.1:3193
healthy(){
 for i in $(seq 1 90); do
  curl -fsS --max-time 3 "$url/health" >/dev/null 2>&1 && return
  sleep 1
 done
 echo "Application did not become healthy" >&2; exit 1
}
request(){ local token="$1" path="$2"; shift 2; curl -fsS --max-time 20 -H "Authorization: Bearer $token" "$url$path" "$@"; }
post(){ local token="$1" path="$2" data="$3"; request "$token" "$path" -H 'Content-Type: application/json' --data "$data"; }
command(){ local token="$1" data="$2"; post "$token" /api/v1/commands "$(jq -c --arg id "$(cat /proc/sys/kernel/random/uuid)" '.+{id:$id}' <<<"$data")"; }
snapshot(){ request "$1" /api/v1/session | jq -e '.snapshot'; }
"${base[@]}" up -d --no-build
healthy
scene=$(snapshot "$GM_TOKEN" | jq -er .scene.id)
managed=$(post "$GM_TOKEN" /api/v1/players '{"name":"recoveryhero"}')
player=$(jq -er .token <<<"$managed")
a=$(command "$GM_TOKEN" '{"type":"world.create","entity":{"kind":"deity","name":"Recovery public","description":"Public canon","visibility":"public"}}' | jq -er .resourceId)
b=$(command "$GM_TOKEN" '{"type":"world.create","entity":{"kind":"lore","name":"Recovery secret","description":"Private canon","visibility":"gm"}}' | jq -er .resourceId)
edge=$(command "$GM_TOKEN" "$(jq -nc --arg a "$a" --arg b "$b" '{type:"world.link",relation:{from:$a,to:$b,label:"knows",visibility:"gm"}}')" | jq -er .resourceId)
roll=$(command "$player" '{"type":"dice.roll","sides":20,"count":1,"modifier":2,"private":true}' | jq -er .resourceId)
base64 -d > "$tmp/map.png" <<'PNG'
iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=
PNG
asset=$(request "$GM_TOKEN" /api/v1/map-background -H "X-Scene-Id: $scene" -H 'Content-Type: image/png' --data-binary @"$tmp/map.png" | jq -er .assetId)
bash scripts/backup.sh graph "$tmp/backup"
backup=$(find "$tmp/backup" -mindepth 1 -maxdepth 1 -type d -print -quit)
test -n "$backup"
(cd "$backup" && sha256sum -c SHA256SUMS)
bash scripts/restore.sh "$backup" "$appvol" "$graphvol"
# Delete the disposable original containers/volumes before starting the restored pair.
"${base[@]}" down -v
"${restored[@]}" up -d --no-build
healthy
snapshot "$GM_TOKEN" | jq -e --arg scene "$scene" --arg asset "$asset" --arg a "$a" --arg b "$b" --arg edge "$edge" --arg roll "$roll" '
 .scene.id==$scene and .scene.backgroundId==$asset and
 any(.entities[];.id==$a and .name=="Recovery public") and
 any(.entities[];.id==$b and .name=="Recovery secret") and
 any(.relations[];.id==$edge and .from==$a and .to==$b) and
 any(.rolls[];.id==$roll and .private)' >/dev/null
snapshot "$player" | jq -e --arg a "$a" --arg b "$b" --arg edge "$edge" --arg roll "$roll" '
 any(.entities[];.id==$a) and all(.entities[];.id!=$b) and
 all(.relations[];.id!=$edge) and any(.rolls[];.id==$roll)' >/dev/null
snapshot "$PLAYER_TOKEN" | jq -e --arg roll "$roll" 'all(.rolls[];.id!=$roll)' >/dev/null
request "$GM_TOKEN" "/api/v1/map-background/$asset" > "$tmp/restored.png"
cmp "$tmp/map.png" "$tmp/restored.png"
new=$(command "$GM_TOKEN" '{"type":"world.create","entity":{"kind":"lore","name":"Post recovery write","description":"test only","visibility":"gm"}}' | jq -er .resourceId)
snapshot "$GM_TOKEN" | jq -e --arg new "$new" 'any(.entities[];.id==$new)' >/dev/null
echo "Persistent graph and app cold recovery passed ($LF_SOURCE_GRAPH -> v3.3.5)."
