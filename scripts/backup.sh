#!/usr/bin/env bash
# Cold backup; does not archive environment secrets or remove volumes.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
mode=${1:-local}
case "$mode" in
 local) compose=(docker compose -f compose.local.yaml); services=(loreforge);;
 proxy) compose=(docker compose -f compose.yaml); services=(loreforge);;
 graph) compose=(docker compose -f compose.yaml -f compose.graph.yaml); services=(loreforge surreal);;
 *) echo "Usage: bash scripts/backup.sh local|proxy|graph [backup-directory]" >&2; exit 2;;
esac
out=${2:-./backups}
mkdir -p "$out"; out=$(cd "$out" && pwd)
target=$(mktemp -d "$out/loreforge-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXX")
volumes=()
for service in "${services[@]}"; do
 cid=$("${compose[@]}" ps -q "$service")
 [[ -n "$cid" ]] || { echo "Service $service must be running" >&2; exit 1; }
 vol=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$cid")
 [[ -n "$vol" ]] || { echo "Missing named /data volume for $service" >&2; exit 1; }
 volumes+=("$vol")
done
docker pull alpine:3.22 >/dev/null
restart=0
restart_services(){
 if [[ "$mode" == graph ]]; then
  "${compose[@]}" start surreal
  for i in $(seq 1 90); do
   if "${compose[@]}" exec -T surreal /surreal is-ready --endpoint http://127.0.0.1:8000 >/dev/null 2>&1; then
    "${compose[@]}" start loreforge; return
   fi
   sleep 1
  done
  echo "SurrealDB did not become ready; inspect logs before starting Loreforge." >&2; return 1
 fi
 "${compose[@]}" start loreforge
}
trap 'if [[ "$restart" == 1 ]]; then restart_services >&2 || true; fi' EXIT
restart=1
"${compose[@]}" stop loreforge
if [[ "$mode" == graph ]]; then "${compose[@]}" stop surreal; fi
for i in "${!services[@]}"; do
 service=${services[$i]}; vol=${volumes[$i]}
 docker run --rm -v "$vol:/source:ro" -v "$target:/backup" alpine:3.22 sh -c 'umask 077; tar -czf "$1" -C /source .; chown "$2:$3" "$1"' sh "/backup/$service.tar.gz" "$(id -u)" "$(id -g)"
done
printf '%s\n' "$mode" > "$target/mode"
(cd "$target" && sha256sum ./*.tar.gz mode > SHA256SUMS)
chmod -R go-rwx "$target"
restart_services
restart=0
echo "Backup: $target (contains private GM data; store securely)"
