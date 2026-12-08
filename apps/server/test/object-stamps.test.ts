import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mapFileSchema} from "@loreforge/contracts";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
const object={name:"Crate",kind:"crate",x:1,y:1,width:1,height:1,hidden:false,layer:"overlay",order:5,opacity:.5};
test("stamps are atomic, idempotent, GM-only and fog-projected; history and portable import retain layers",()=>{
 const s=new Store(":memory:");try{
 const run=(data:object,who:typeof gm|typeof p=gm)=>s.command(who,{id:randomUUID(),...data});
 const sceneId=run({type:"scene.create",name:"Workshop",width:6,height:6}).resourceId!;
 const objects=[object,{...object,name:"Secret",x:2,hidden:true}];
 assert.throws(()=>run({type:"object.stamp",sceneId,objects},p),/GM only/);
 assert.throws(()=>run({type:"object.stamp",sceneId,objects:[object,{...object,x:5,width:2}]}),/outside scene/);
 assert.equal(s.snapshot(gm).objects.length,0);
 const command={type:"object.stamp",id:randomUUID(),sceneId,objects};
 const first=s.command(gm,command);assert.deepEqual(s.command(gm,command),first);
 assert.equal(s.snapshot(gm).objects.length,2);
 assert.equal(s.snapshot(gm).objects[0]!.layer,"overlay");
 run({type:"fog.configure",sceneId,enabled:true,visionRadius:1});
 assert.equal(s.snapshot(p).objects.length,0);
 run({type:"fog.reveal",sceneId,cells:[{x:1,y:1},{x:2,y:1}]});
 assert.deepEqual(s.snapshot(p).objects.map(o=>o.name),["Crate"]);
 run({type:"map.undo",sceneId});run({type:"map.undo",sceneId});run({type:"map.undo",sceneId});
 assert.equal(s.snapshot(gm).objects.length,0);
 run({type:"map.redo",sceneId});assert.equal(s.snapshot(gm).objects.length,2);
 const map={format:"loreforge-map",version:1,name:"Imported",width:6,height:6,cellFeet:5,visionRadius:3,tiles:[],walls:[],lights:[],objects};
 assert.equal(mapFileSchema.safeParse({...map,objects:[{...object,opacity:2}]}).success,false);
 run({type:"scene.import",map});assert.equal(s.snapshot(gm).objects[0]!.opacity,.5);assert.equal(s.snapshot(gm).objects[0]!.order,5);
 }finally{s.close()}
});
