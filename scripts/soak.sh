#!/usr/bin/env bash
# Explicitly disposable benchmark. Never connect to a live campaign or mount its data.
set +x
set -euo pipefail
[[ "${LOREFORGE_DISPOSABLE_SOAK:-}" == yes ]] || { echo "Set LOREFORGE_DISPOSABLE_SOAK=yes for a disposable run" >&2; exit 2; }
image=${1:?locally loaded verified image}
backend=${2:?sqlite or surreal}
duration=${3:-86400}
interval=${LOREFORGE_SOAK_INTERVAL_SECONDS:-30}
[[ "$backend" == sqlite || "$backend" == surreal ]] || exit 2
[[ "$duration" =~ ^[1-9][0-9]{0,4}$ && "$interval" =~ ^[1-9][0-9]{0,2}$ ]] || exit 2
((duration>=10 && duration<=86400 && interval>=10 && interval<=300)) || exit 2
cd "$(dirname "$0")/.."
command -v pnpm >/dev/null
command -v openssl >/dev/null
docker image inspect "$image" >/dev/null
docker image inspect alpine:3.22 >/dev/null
if [[ "$backend" == surreal ]]; then docker image inspect surrealdb/surrealdb:v3.3.5 >/dev/null; fi
prefix="lf-soak-$(openssl rand -hex 12)"
app="$prefix-app"; db="$prefix-db"; network="$prefix-net"; data="$prefix-data"; graphData="$prefix-graph"
gm=$(openssl rand -hex 32); player=$(openssl rand -hex 32); display=$(openssl rand -hex 32); mcp=$(openssl rand -hex 32); pass=$(openssl rand -hex 32)
sampler=""
createdApp=0; createdDb=0; createdData=0; createdGraph=0; createdNetwork=0
label="org.loreforge.disposable-soak=$prefix"
cleanup(){
 local result=$?
 if ((result!=0)); then
  # Only synthetic disposable containers. Do not dump environment/inspect JSON.
  # Redact all generated credentials even if a component logged one.
  for name in "$app" "$db"; do
   if docker container inspect "$name" >/dev/null 2>&1 && [[ "$(docker container inspect --format '{{index .Config.Labels "org.loreforge.disposable-soak"}}' "$name")" == "$prefix" ]]; then
    docker container inspect --format '{{.Name}} status={{.State.Status}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}}' "$name" >&2 || true
    docker logs --tail 35 "$name" 2>&1 | sed -E 's/[0-9a-fA-F]{64}/[REDACTED]/g' >&2 || true
   fi
  done
 fi
 if [[ -n "$sampler" ]]; then kill "$sampler" 2>/dev/null || true; wait "$sampler" 2>/dev/null || true; fi
 if ((createdApp)); then docker rm -f "$app" >/dev/null 2>&1 || true; fi
 if ((createdDb)); then docker rm -f "$db" >/dev/null 2>&1 || true; fi
 if ((createdData)); then docker volume rm "$data" >/dev/null 2>&1 || true; fi
 if ((createdGraph)); then docker volume rm "$graphData" >/dev/null 2>&1 || true; fi
 if ((createdNetwork)); then docker network rm "$network" >/dev/null 2>&1 || true; fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
# Docker volume create can return a pre-existing volume. Refuse collisions
# and verify the ownership label before mounting it.
create_volume(){
 local name="$1"
 if docker volume inspect "$name" >/dev/null 2>&1; then echo "Disposable volume already exists" >&2; return 1; fi
 docker volume create --label "$label" "$name" >/dev/null
 [[ "$(docker volume inspect --format '{{index .Labels "org.loreforge.disposable-soak"}}' "$name")" == "$prefix" ]]
}
docker network create --label "$label" "$network" >/dev/null
createdNetwork=1
create_volume "$data"
createdData=1
graph=()
if [[ "$backend" == surreal ]]; then
 create_volume "$graphData"
 createdGraph=1
 docker run --rm --pull never --network none --user 0:0 --mount "type=volume,source=$graphData,target=/data,volume-nocopy" alpine:3.22 sh -ec 'chown 65532:65532 /data && chmod 0700 /data && test "$(stat -c "%u:%g:%a" /data)" = "65532:65532:700"'
 docker run -d --pull never --name "$db" --label "$label" --label traefik.enable=false --network "$network" --user 65532:65532 --mount "type=volume,source=$graphData,target=/data,volume-nocopy" -e SURREAL_USER=root -e "SURREAL_PASS=$pass" surrealdb/surrealdb:v3.3.5 start --bind 0.0.0.0:8000 surrealkv:/data/loreforge.db >/dev/null
 createdDb=1
 for i in $(seq 1 60); do
  [[ "$(docker container inspect --format '{{.State.Running}}' "$db")" == true ]] || { echo "Disposable graph container exited before readiness" >&2; exit 1; }
  docker exec "$db" /surreal is-ready --endpoint http://127.0.0.1:8000 >/dev/null 2>&1 && break
  sleep 1
 done
 docker exec "$db" /surreal is-ready --endpoint http://127.0.0.1:8000 >/dev/null
 graph=(-e STORE=surreal -e "SURREAL_URL=http://$db:8000" -e SURREAL_USER=root -e "SURREAL_PASS=$pass")
fi
# A loopback-only random host port; allow Origin via the local actual endpoint.
# The load client uses WebSocket without an Origin header; VTT_PUBLIC_URL still
# remains a bare local origin, never the production domain.
docker run -d --pull never --name "$app" --label "$label" --label traefik.enable=false --network "$network" -p 127.0.0.1::3000 -v "$data:/data" -e VTT_PUBLIC_URL=http://127.0.0.1 -e "GM_TOKEN=$gm" -e "PLAYER_TOKEN=$player" -e "DISPLAY_TOKEN=$display" -e "LOREFORGE_MCP_TOKEN=$mcp" "${graph[@]}" "$image" >/dev/null
createdApp=1
address=$(docker port "$app" 3000/tcp)
[[ "$address" =~ ^127\.0\.0\.1:[0-9]+$ ]] || exit 1
url="http://$address"
for i in $(seq 1 60); do
 [[ "$(docker container inspect --format '{{.State.Running}}' "$app")" == true ]] || { echo "Disposable application exited before readiness" >&2; exit 1; }
 curl -fsS --max-time 3 "$url/health" >/dev/null 2>&1 && break
 sleep 1
done
curl -fsS "$url/health" >/dev/null
containers=("$app")
if [[ "$backend" == surreal ]]; then containers+=("$db"); fi
printf 'Disposable soak backend=%s duration=%s interval=%s\n' "$backend" "$duration" "$interval"
docker image inspect "$image" --format 'Image ID: {{.Id}}'
(
 while :; do
  printf 'resource_sample_utc=%s\n' "$(date -u +%FT%TZ)"
  docker stats --no-stream --format '{{json .}}' "${containers[@]}" || { echo "Resource sampling failed" >&2; exit 1; }
  sleep 60
 done
) &
sampler=$!
LOREFORGE_DISPOSABLE_LOAD_TEST=yes LOREFORGE_LOAD_SCALE=yes LOREFORGE_SOAK_SECONDS="$duration" LOREFORGE_SOAK_INTERVAL_SECONDS="$interval" LOREFORGE_LOAD_URL="$url" LOREFORGE_LOAD_GM_TOKEN="$gm" pnpm --filter @loreforge/server exec tsx test/load-smoke.ts
# Detect a failed sampler rather than reporting a complete run without metrics.
kill -0 "$sampler" 2>/dev/null || { echo "Resource sampler terminated" >&2; exit 1; }
# Record approximate final storage size of disposable volumes only.
docker run --rm --pull never --network none -v "$data:/data:ro" alpine:3.22 du -sk /data
if [[ "$backend" == surreal ]]; then docker run --rm --pull never --network none -v "$graphData:/data:ro" alpine:3.22 du -sk /data; fi
printf 'Disposable soak completed successfully; cleanup follows.\n'
