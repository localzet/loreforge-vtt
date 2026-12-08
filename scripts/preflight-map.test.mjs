import test from "node:test";
import assert from "node:assert/strict";
import {projectedAssetIds,mapProbePlan,checkMapAssets} from "./preflight-map.mjs";
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0"),a=id(1),b=id(2),c=id(3);
const asset=assetId=>({assetId,mime:"image/png"});
const base=()=>({sequence:7,mapAssets:[],mapPrefabs:[],scene:{fog:true,terrainArt:{style:"textured",atlases:[{terrain:"grass",assetId:b}]}},tiles:[{x:1,y:1,terrain:"grass"}],explored:[{x:1,y:1}],objects:[{x:1,y:1,width:1,height:1,hidden:false,assetId:a}]});
test("sample visible object and atlas; only unprojected catalog entries are denied",()=>{
 const view=base(),gm={sequence:7,mapAssets:[asset(a),asset(b),asset(c)]};
 assert.deepEqual([...projectedAssetIds(view)],[a,b]);
 assert.deepEqual(mapProbePlan(gm,view),{allowed:[asset(a),asset(b)],denied:[asset(c)]});
 assert.throws(()=>mapProbePlan({...gm,sequence:8},view),/quiet campaign/);
});
test("reject secrets, unknown terrain, partially explored object and inactive atlas",()=>{
 for(const mutate of [s=>s.mapAssets.push(asset(c)),s=>s.mapPrefabs.push({}),s=>s.objects[0].hidden=true,s=>s.objects[0].width=2,s=>s.tiles.push({x:2,y:2,terrain:"grass"}),s=>s.scene.terrainArt.atlases[0].terrain="water",s=>s.scene.terrainArt.style="flat",s=>s.scene.backgroundId=c]){
  const view=base();mutate(view);assert.throws(()=>projectedAssetIds(view));
 }
});
test("bounded authenticated and unauthenticated probes; cancel response body",async()=>{
 const calls=[];let canceled=0;
 const request=async(path,token,status)=>{calls.push({path,token,status});return status===200?{headers:new Headers({"content-type":"image/png","content-disposition":"attachment","x-content-type-options":"nosniff"}),body:{cancel:async()=>{canceled++}}}:null};
 const result=await checkMapAssets(request,{token:"gm",snapshot:{sequence:7,mapAssets:[asset(a),asset(b),asset(c)]}},[{token:"player",snapshot:base()}]);
 assert.deepEqual(result,{allowed:2,denied:1});assert.equal(canceled,2);
 assert.equal(calls.length,6);assert.deepEqual(calls.map(x=>x.status),[401,404,404,200,200,404]);
 assert.ok(calls[0].path.startsWith("/api/v1/map-assets/"));
});
