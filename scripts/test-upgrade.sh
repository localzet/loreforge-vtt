#!/usr/bin/env bash
# Disposable CI-only migration exercise; never use production volumes.
set -euo pipefail
[[ "${LOREFORGE_DISPOSABLE_UPGRADE_TEST:-}" == yes ]] || { echo "Disposable test opt-in required" >&2; exit 1; }
version=${1:?old release tag}
backend=${2:?sqlite or surreal}
candidate=${3:?candidate image}
case "$version" in
 v0.1.0-beta.1) digest=cfcfc30c6362a6346f580b79b80da2de775bb9c6f3f0525807f8971666f574fb ;;
 v0.2.0-beta.2) digest=5c0bee7d8f5501f623f03fa26a4538c47638a655427668845fc1659626a0077d ;;
 v0.2.0-beta.3) digest=9e96fe2dc49f8fc4b2752d03d1b4bfa4ab03d9a367b9f6f3e3280ee9f0b95a5e ;;
 v0.2.0-beta.4) digest=05d4d2669af496d554400e55a7bed8bd5d2ca126cdaec2a914471bfbd9aee847 ;;
 v0.2.0-beta.5) digest=1c07416f8918870ec778866eea4ec425ef8903fdb3b41635c14228585f10addd ;;
 v1.0.0-rc.1) digest=6f3bd4a6363972078db4da71596f7664a1f3483e3f7aae11891640f28488dff4 ;;
 v1.0.0-rc.2) digest=5a254da9e0eabbc234c962bff1f64b1377597c08bf8fd5fd41342298c84ec75b ;;
 v1.0.0-rc.3) digest=8f509c1726431291c3fad116721048fa312127987b85b5d9148a53095e185941 ;;
 *) exit 2 ;;
esac
[[ "$backend" == sqlite || "$backend" == surreal ]] || exit 2
tmp=$(mktemp -d)
prefix="lf-upgrade-$(openssl rand -hex 6)"
app="$prefix-app"; db="$prefix-db"; network="$prefix-net"; vol="$prefix-data"
gm=$(openssl rand -hex 32); player=$(openssl rand -hex 32); display=$(openssl rand -hex 32); mcp=$(openssl rand -hex 32); pass=$(openssl rand -hex 32)
cleanup(){
 docker rm -f "$app" "$db" >/dev/null 2>&1 || true
 docker volume rm "$vol" >/dev/null 2>&1 || true
 docker network rm "$network" >/dev/null 2>&1 || true
 rm -rf "$tmp"
}
trap cleanup EXIT
archive="loreforge-$version-linux-amd64.tar.gz"
gh release download "$version" --repo "$GITHUB_REPOSITORY" --pattern "$archive" --dir "$tmp"
printf '%s  %s\n' "$digest" "$tmp/$archive" | sha256sum -c -
docker load -i "$tmp/$archive"
old="ghcr.io/${GITHUB_REPOSITORY,,}:$version"
docker network create "$network" >/dev/null
docker volume create "$vol" >/dev/null
graph=()
if [[ "$backend" == surreal ]]; then
 graphVersion=v3.2.6
 if [[ "$version" == v0.2.0-beta.4 || "$version" == v0.2.0-beta.5 || "$version" == v1.0.0-rc.1 || "$version" == v1.0.0-rc.2 || "$version" == v1.0.0-rc.3 ]]; then graphVersion=v3.3.5; fi
 docker run -d --name "$db" --network "$network" -e SURREAL_USER=root -e SURREAL_PASS="$pass" surrealdb/surrealdb:"$graphVersion" start --bind 0.0.0.0:8000 memory >/dev/null
 graph=(-e STORE=surreal -e "SURREAL_URL=http://$db:8000" -e SURREAL_USER=root -e "SURREAL_PASS=$pass")
 # Allow DB startup; app startup is verified separately.
 sleep 5
fi
start(){
 local image="$1"
 docker run -d --name "$app" --network "$network" -p 127.0.0.1:3190:3000 -v "$vol:/data" -e VTT_PUBLIC_URL=http://127.0.0.1:3190 -e "GM_TOKEN=$gm" -e "PLAYER_TOKEN=$player" -e "DISPLAY_TOKEN=$display" -e "LOREFORGE_MCP_TOKEN=$mcp" "${graph[@]}" "$image" >/dev/null
 for i in $(seq 1 60); do curl -fsS http://127.0.0.1:3190/health >/dev/null 2>&1 && return; sleep 1; done
 echo "Application did not become healthy" >&2; exit 1
}
url=http://127.0.0.1:3190
request(){ local token="$1" path="$2"; shift 2; curl -fsS --max-time 20 -H "Authorization: Bearer $token" "$url$path" "$@"; }
post(){ local token="$1" path="$2" data="$3"; request "$token" "$path" -H 'Content-Type: application/json' --data "$data"; }
command(){ local token="$1" data="$2"; post "$token" /api/v1/commands "$(jq -c --arg id "$(cat /proc/sys/kernel/random/uuid)" '.+{id:$id}' <<<"$data")"; }
snapshot(){ request "$1" /api/v1/session | jq -e '.snapshot'; }
start "$old"
scene=$(snapshot "$gm" | jq -er .scene.id)
managed=$(post "$gm" /api/v1/players '{"name":"upgradehero"}')
managedToken=$(jq -er .token <<<"$managed"); owner=$(jq -er .id <<<"$managed")
sheet=$(jq -nc --arg owner "$owner" '{name:"Upgrade hero",ruleset:"dnd5e-2024",owner:$owner,level:3,className:"Wizard",abilities:{str:10,dex:12,con:14,int:16,wis:10,cha:10},skills:{},savingThrows:[],hp:17,maxHp:20,armorClass:12,speed:30,inventory:["Rope"],spells:["Light"],notes:"Migration fixture"}')
actor=$(command "$gm" "$(jq -nc --argjson sheet "$sheet" '{type:"character.create",sheet:$sheet}')" | jq -er .resourceId)
token=$(command "$gm" "$(jq -nc --arg sceneId "$scene" --arg actorId "$actor" --arg owner "$owner" '{type:"token.create",sceneId:$sceneId,token:{name:"Upgrade hero",owner:$owner,actorId:$actorId,hidden:false,x:2,y:3}}')" | jq -er .resourceId)
a=$(command "$gm" '{"type":"world.create","entity":{"kind":"deity","name":"Upgrade public","description":"Public canon","visibility":"public"}}' | jq -er .resourceId)
b=$(command "$gm" '{"type":"world.create","entity":{"kind":"lore","name":"Upgrade secret","description":"Private canon","visibility":"gm"}}' | jq -er .resourceId)
edge=$(command "$gm" "$(jq -nc --arg a "$a" --arg b "$b" '{type:"world.link",relation:{from:$a,to:$b,label:"knows",visibility:"gm"}}')" | jq -er .resourceId)
roll=$(command "$managedToken" '{"type":"dice.roll","sides":20,"count":1,"modifier":2,"private":true}' | jq -er .resourceId)
base64 -d > "$tmp/map.png" <<'PNG'
iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=
PNG
asset=$(request "$gm" /api/v1/map-background -H "X-Scene-Id: $scene" -H 'Content-Type: image/png' --data-binary @"$tmp/map.png" | jq -er .assetId)
if [[ "$version" == v0.2.0-beta.2 || "$version" == v0.2.0-beta.3 || "$version" == v0.2.0-beta.4 || "$version" == v0.2.0-beta.5 || "$version" == v1.0.0-rc.1 || "$version" == v1.0.0-rc.2 || "$version" == v1.0.0-rc.3 ]]; then
 accountPass=$(openssl rand -hex 24)
 accountToken=$(post "$managedToken" /api/v1/accounts/register "$(jq -nc --arg password "$accountPass" '{username:"upgradehero",password:$password}')" | jq -er .token)
 post "$accountToken" /api/v1/accounts/select '{"campaignId":"main"}' >/dev/null
fi
# RC.3 introduced raster map props, reusable prefabs and terrain atlases.
# Seed these in the actual published image, not just the candidate.
if [[ "$version" == v1.0.0-rc.3 ]]; then
 sourceId=$(cat /proc/sys/kernel/random/uuid)
 propSha=$(sha256sum "$tmp/map.png" | cut -d' ' -f1)
 propPack=$(jq -nc --arg id "$sourceId" --arg base64 "$(base64 -w0 "$tmp/map.png")" --arg sha "$propSha" --argjson bytes "$(wc -c < "$tmp/map.png")" '{format:"loreforge-map-assets",version:1,assets:[{asset:{assetId:$id,name:"Migration prop",category:"Fixtures",author:"Test author",license:"CC0-1.0",tags:["migration"],width:1,height:1,mime:"image/png",bytes:$bytes},base64:$base64,sha256:$sha}]}')
 prop=$(post "$gm" /api/v1/map-assets "$propPack" | jq -er --arg id "$sourceId" '.ids[$id]')
 objectData=$(jq -nc --arg assetId "$prop" '{name:"Migration prop",kind:"marker",x:5,y:5,width:1,height:1,hidden:true,assetId:$assetId,layer:"overlay"}')
 objectId=$(command "$gm" "$(jq -nc --arg sceneId "$scene" --argjson object "$objectData" '{type:"object.create",sceneId:$sceneId,object:$object}')" | jq -er .resourceId)
 prefab=$(command "$gm" "$(jq -nc --arg sceneId "$scene" --arg id "$objectId" '{type:"prefab.capture",sceneId:$sceneId,name:"Migration prefab",objectIds:[$id]}')" | jq -er .resourceId)
 template=$(command "$gm" '{"type":"template.save","template":{"name":"Migration template","fields":[{"key":"gold","label":"Gold","kind":"number"}]}}' | jq -er .resourceId)
 command "$gm" "$(jq -nc --arg actorId "$actor" --arg templateId "$template" --argjson sheet "$sheet" '{type:"character.update",actorId:$actorId,revision:0,sheet:($sheet+{templateId:$templateId,customValues:{gold:7}})}')" >/dev/null
fi
snapshot "$gm" > "$tmp/before.json"
docker stop "$app" >/dev/null; docker rm "$app" >/dev/null
start "$candidate"
snapshot "$gm" > "$tmp/after.json"
# Compare stable game identities and content, not newly defaulted optional fields.
jq -e --arg scene "$scene" --arg actor "$actor" --arg token "$token" --arg a "$a" --arg b "$b" --arg edge "$edge" --arg roll "$roll" --arg asset "$asset" '
 .scene.id==$scene and .scene.backgroundId==$asset and
 any(.characters[];.id==$actor and .hp==17 and .inventory==["Rope"]) and
 any(.tokens[];.id==$token and .actorId==$actor and .x==2 and .y==3) and
 any(.entities[];.id==$a and .name=="Upgrade public") and
 any(.entities[];.id==$b and .name=="Upgrade secret") and
 any(.relations[];.id==$edge and .from==$a and .to==$b) and
 any(.rolls[];.id==$roll and .private)
' "$tmp/after.json" >/dev/null
snapshot "$managedToken" | jq -e --arg actor "$actor" --arg b "$b" --arg edge "$edge" --arg roll "$roll" 'any(.characters[];.id==$actor) and (all(.entities[];.id!=$b)) and (all(.relations[];.id!=$edge)) and any(.rolls[];.id==$roll)' >/dev/null
snapshot "$player" | jq -e --arg actor "$actor" --arg roll "$roll" 'all(.characters[];.id!=$actor) and all(.rolls[];.id!=$roll)' >/dev/null
request "$gm" "/api/v1/map-background/$asset" > "$tmp/restored.png"
cmp "$tmp/map.png" "$tmp/restored.png"
if [[ "$version" == v0.2.0-beta.2 || "$version" == v0.2.0-beta.3 || "$version" == v0.2.0-beta.4 || "$version" == v0.2.0-beta.5 || "$version" == v1.0.0-rc.1 || "$version" == v1.0.0-rc.2 || "$version" == v1.0.0-rc.3 ]]; then
 login=$(post "$managedToken" /api/v1/accounts/login "$(jq -nc --arg password "$accountPass" '{username:"upgradehero",password:$password}')")
 accountToken=$(jq -er .token <<<"$login")
 request "$accountToken" /api/v1/accounts/me | jq -e '.username=="upgradehero" and any(.memberships[];.campaignId=="main")' >/dev/null
fi
if [[ "$version" == v1.0.0-rc.3 ]]; then
 jq -e --arg prop "$prop" --arg object "$objectId" --arg prefab "$prefab" --arg template "$template" --arg actor "$actor" '
  any(.mapAssets[];.assetId==$prop and .license=="CC0-1.0") and
  any(.objects[];.id==$object and .assetId==$prop and .hidden and .layer=="overlay") and
  any(.mapPrefabs[];.id==$prefab and any(.objects[];.assetId==$prop and .hidden and .x==0 and .y==0)) and
  any(.templates[];.id==$template and any(.fields[];.key=="gold" and .kind=="number")) and
  any(.characters[];.id==$actor and .templateId==$template and .customValues.gold==7)
 ' "$tmp/after.json" >/dev/null
 snapshot "$managedToken" | jq -e --arg object "$objectId" --arg template "$template" --arg actor "$actor" '(.mapAssets|length)==0 and (.mapPrefabs|length)==0 and all(.objects[];.id!=$object) and any(.templates[];.id==$template) and any(.characters[];.id==$actor and .customValues.gold==7)' >/dev/null
 snapshot "$player" | jq -e --arg template "$template" 'all(.templates[];.id!=$template)' >/dev/null
 request "$gm" "/api/v1/map-assets/$prop" > "$tmp/restored-prop.png"
 cmp "$tmp/map.png" "$tmp/restored-prop.png"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $managedToken" "$url/api/v1/map-assets/$prop")
 test "$status" = 404
 command "$gm" "$(jq -nc --arg sceneId "$scene" --arg objectId "$objectId" --argjson object "$objectData" '{type:"object.update",sceneId:$sceneId,objectId:$objectId,object:($object+{hidden:false})}')" >/dev/null
 request "$managedToken" "/api/v1/map-assets/$prop" > "$tmp/public-prop.png"
 cmp "$tmp/map.png" "$tmp/public-prop.png"
fi
revision=$(jq -er --arg token "$token" '.tokens[]|select(.id==$token)|.revision' "$tmp/after.json")
command "$managedToken" "$(jq -nc --arg sceneId "$scene" --arg tokenId "$token" --argjson revision "$revision" '{type:"token.move",sceneId:$sceneId,tokenId:$tokenId,revision:$revision,x:3,y:3}')" >/dev/null
snapshot "$gm" | jq -e --arg token "$token" 'any(.tokens[];.id==$token and .x==3 and .y==3)' >/dev/null
printf 'Upgrade passed: %s -> candidate (%s)\n' "$version" "$backend"
