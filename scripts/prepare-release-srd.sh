#!/usr/bin/env bash
# Extract only the licensed content pack from the verified published beta.4.
# The historical container is never started. No fallback to a partial pack.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
repo=localzet/loreforge-vtt
version=v0.2.0-beta.4
archive="loreforge-$version-linux-amd64.tar.gz"
digest=05d4d2669af496d554400e55a7bed8bd5d2ca126cdaec2a914471bfbd9aee847
image="ghcr.io/$repo:$version"
image_id=sha256:c6108b4d3649baab3c4eb2f4a79b83e0e66ddbb8870d2e335f39d82a379d6608
tmp=$(mktemp -d)
container=''
cleanup(){ if [[ -n "$container" ]]; then docker rm -v "$container" >/dev/null 2>&1 || true; fi; rm -rf "$tmp"; }
trap cleanup EXIT
mkdir -p release-content
gh release download "$version" --repo "$repo" --pattern "$archive" --dir "$tmp"
printf '%s  %s\n' "$digest" "$tmp/$archive" | sha256sum -c -
docker load -i "$tmp/$archive"
test "$(docker image inspect "$image" --format '{{.Id}}')" = "$image_id"
container=$(docker create "$image")
docker cp "$container:/app/content/compendium.json" "$tmp/compendium.json"
test -f "$tmp/compendium.json" && test ! -L "$tmp/compendium.json"
test "$(stat -c %s "$tmp/compendium.json")" -le 83886080
install -m 0644 "$tmp/compendium.json" release-content/compendium.json
sha256sum release-content/compendium.json
