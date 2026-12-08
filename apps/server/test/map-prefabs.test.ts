import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
test("prefabs capture relative positions and are GM-only independent copies across scenes",()=>{
 const s=new Store(":memory:");try{
 const run=(data:object,who:typeof gm|typeof p=gm)=>s.command(who,{id:randomUUID(),...data});
 const sceneId=s.snapshot(gm).scene.id;
 const object={name:"Crate",kind:"crate",x:3,y:4,width:1,height:1,hidden:true};
 const a=run({type:"object.create",sceneId,object}).resourceId!,b=run({type:"object.create",sceneId,object:{...object,x:5,y:6,hidden:false}}).resourceId!;
 const capture={type:"prefab.capture",sceneId,name:"Crates",objectIds:[a,b]};
 assert.throws(()=>run(capture,p),/GM only/);
 assert.throws(()=>run({...capture,objectIds:[a,a]}),/Duplicate/);
 assert.throws(()=>run({...capture,objectIds:[a,randomUUID()]}),/unavailable/);
 const cmd={id:randomUUID(),...capture};const receipt=s.command(gm,cmd);assert.deepEqual(s.command(gm,cmd),receipt);
 const prefab=s.snapshot(gm).mapPrefabs![0]!;
 assert.deepEqual(prefab.objects.map(o=>[o.x,o.y,o.hidden]),[[0,0,true],[2,2,false]]);assert.equal(s.snapshot(p).mapPrefabs?.length,0);
 run({type:"object.delete",sceneId,objectId:a});
 const newScene=run({type:"scene.create",name:"New scene",width:6,height:6}).resourceId!;
 run({type:"object.stamp",sceneId:newScene,objects:prefab.objects});
 assert.equal(s.snapshot(gm).objects.length,2);
 assert.throws(()=>run({type:"prefab.delete",prefabId:prefab.id},p),/GM only/);
 run({type:"prefab.delete",prefabId:prefab.id});assert.equal(s.snapshot(gm).mapPrefabs?.length,0);assert.equal(s.snapshot(gm).objects.length,2);
 }finally{s.close()}
});
