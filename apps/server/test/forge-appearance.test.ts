import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
test("appearance mutations are GM-only, validated and undoable without changing visibility mechanics",()=>{
 const s=new Store(":memory:");
 const run=(type:string,data:object={},who:typeof gm|typeof p=gm)=>s.command(who,{type,id:randomUUID(),...data});
 try{
  const sceneId=s.snapshot(gm).scene.id,material={color:"#aabbcc",roughness:.3,metallic:.5,emissive:"#ff0000",emission:1};
  const objectId=run("object.create",{sceneId,object:{name:"Relic",x:1,y:1,width:1,height:1,kind:"marker",hidden:false}}).resourceId!;
  const lightId=run("light.create",{sceneId,light:{x:1,y:1,radius:4}}).resourceId!;
  const before=s.snapshot(gm).illuminated;
  const appearance={color:"#3366ff",intensity:0,flicker:0,height:2};
  assert.throws(()=>run("object.material",{sceneId,objectId,material},p),/GM only/);
  assert.throws(()=>run("object.material",{sceneId,objectId,material:{...material,metallic:3}}));
  run("object.material",{sceneId,objectId,material});assert.deepEqual(s.snapshot(gm).objects[0]?.material,material);
  run("light.appearance",{sceneId,lightId,appearance});assert.deepEqual(s.snapshot(gm).illuminated,before);
  run("map.undo",{sceneId});assert.equal(s.snapshot(gm).lights[0]?.appearance,undefined);
  run("map.redo",{sceneId});assert.deepEqual(s.snapshot(gm).lights[0]?.appearance,appearance);
  run("map.material",{sceneId,terrain:"water",material});assert.equal(s.snapshot(p).scene.terrainMaterials?.water,undefined);
 }finally{s.close()}
});
