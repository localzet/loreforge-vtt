import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
const key=({x,y})=>x+","+y;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Inspect only the role's own snapshot. No GM-only references are logged. */
export function projectedAssetIds(s){
 assert.ok(Array.isArray(s.mapAssets)&&s.mapAssets.length===0,"Map asset catalog projected");
 assert.ok(Array.isArray(s.mapPrefabs)&&s.mapPrefabs.length===0,"Map prefab catalog projected");
 assert.ok(Array.isArray(s.objects)&&Array.isArray(s.tiles)&&Array.isArray(s.explored),"Map projection unavailable");
 const known=new Set(s.explored.map(key)),terrain=new Set(s.tiles.map(t=>t.terrain)),ids=new Set();
 if(s.scene.fog){
  assert.ok(!s.scene.backgroundId,"Original fog background projected");
  assert.ok(s.tiles.every(t=>known.has(key(t))),"Unexplored terrain projected");
 }
 for(const o of s.objects){
  assert.ok(!o.hidden,"Hidden map object projected");
  assert.ok(Number.isInteger(o.width)&&Number.isInteger(o.height)&&o.width>=1&&o.height>=1&&o.width<=20&&o.height<=20,"Invalid object footprint");
  if(s.scene.fog)for(let y=0;y<o.height;y++)for(let x=0;x<o.width;x++)assert.ok(known.has(key({x:o.x+x,y:o.y+y})),"Unexplored map object projected");
  if(o.assetId){assert.ok(uuid.test(o.assetId),"Invalid projected asset ID");ids.add(o.assetId)}
 }
 const art=s.scene.terrainArt;
 if(art){assert.ok(Array.isArray(art.atlases),"Invalid terrain atlas projection");
  assert.ok(art.style==="textured"||art.atlases.length===0,"Inactive terrain atlas projected");
  for(const a of art.atlases){assert.ok(terrain.has(a.terrain),"Undisclosed terrain atlas projected");assert.ok(uuid.test(a.assetId),"Invalid projected atlas ID");ids.add(a.assetId)}
 }
 return ids;
}
/** Select bounded samples; run with no concurrent GM edits. */
export function mapProbePlan(gm,view){
 assert.ok(gm.sequence===view.sequence,"Map changed during preflight; retry on a quiet campaign");
 assert.ok(Array.isArray(gm.mapAssets),"Map asset catalog unavailable (RC.3+ required)");
 const visible=projectedAssetIds(view),catalog=new Map(gm.mapAssets.map(a=>[a.assetId,a]));
 assert.ok([...visible].every(id=>catalog.has(id)),"Projected asset absent from GM catalog");
 const allowed=[...visible].slice(0,2).map(id=>catalog.get(id)),denied=gm.mapAssets.filter(a=>!visible.has(a.assetId)).slice(0,2);
 return {allowed,denied};
}
export async function checkMapAssets(request,gm,views){
 const missing=randomUUID();
 const path=id=>"/api/v1/map-assets/"+id;
 await request(path(missing),undefined,401);
 await request(path(missing),gm.token,404);
 let allowed=0,denied=0;
 for(const {token,snapshot} of views){
  const plan=mapProbePlan(gm.snapshot,snapshot);
  await request(path(missing),token,404);
  for(const a of plan.allowed){
   const r=await request(path(a.assetId),token,200);
   try{assert.equal(r.headers.get("content-type")?.split(";")[0],a.mime,"Asset MIME mismatch");
    assert.match(r.headers.get("content-disposition")??"",/^attachment/i,"Asset disposition missing");
    assert.equal(r.headers.get("x-content-type-options"),"nosniff","Asset nosniff missing");
   }finally{await r.body?.cancel()}
   allowed++;
  }
  for(const a of plan.denied){await request(path(a.assetId),token,404);denied++}
 }
 return {allowed,denied};
}
