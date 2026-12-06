#!/usr/bin/env bash
# Restore to new, empty, explicitly named volumes, never overwrite live data.
set -euo pipefail
umask 077
if [[ $# -lt 2 || $# -gt 3 ]]; then echo "Usage: bash scripts/restore.sh BACKUP_DIR NEW_APP_VOLUME [NEW_GRAPH_VOLUME]" >&2; exit 2; fi
dir=$(cd "$1" && pwd); app=$2; graph=${3:-}
[[ "$app" =~ ^[a-zA-Z0-9][a-zA-Z0-9_.-]*$ ]] || exit 2
if [[ -n "$graph" ]]; then [[ "$graph" =~ ^[a-zA-Z0-9][a-zA-Z0-9_.-]*$ && "$app" != "$graph" ]] || exit 2; fi
mode=$(cat "$dir/mode")
case "$mode" in local|proxy) [[ -z "$graph" ]] || exit 2;; graph) [[ -n "$graph" ]] || exit 2;; *) exit 2;; esac
(cd "$dir" && sha256sum -c SHA256SUMS)
docker pull alpine:3.22 >/dev/null
for volume in "$app" ${graph:+"$graph"}; do
 if docker volume inspect "$volume" >/dev/null 2>&1; then echo "Volume already exists: $volume; refusing overwrite" >&2; exit 1; fi
done
# Only restore archives produced by the trusted local backup script.
docker volume create "$app" >/dev/null
docker run --rm -v "$app:/target" -v "$dir:/backup:ro" alpine:3.22 tar -xzf /backup/loreforge.tar.gz -C /target
if [[ -n "$graph" ]]; then
 docker volume create "$graph" >/dev/null
 docker run --rm -v "$graph:/target" -v "$dir:/backup:ro" alpine:3.22 tar -xzf /backup/surreal.tar.gz -C /target
fi
echo "Restored new volumes. Verify in an isolated Compose project before switching production."
