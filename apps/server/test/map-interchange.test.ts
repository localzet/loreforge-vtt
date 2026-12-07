import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mapFileSchema} from "@loreforge/contracts";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
const map={format:"loreforge-map",version:1,name:"Imported",width:8,height:8,cellFeet:5,visionRadius:3,tiles:[{x:1,y:1,terrain:"stone"}],walls:[{ax:3.25,ay:0,bx:3.25,by:8,door:false,open:false}],lights:[{x:2,y:2,radius:3}],objects:[{name:"Hidden chest",kind:"crate",x:2,y:2,width:1,height:1,hidden:true},{name:"Table",kind:"table",x:3,y:3,width:2,height:1,hidden:false}]};
test("portable maps validate bounds and imports preserve fog and geometry",()=>{
 const s=new Store(":memory:");try{
  const cmd=(data:object,who:typeof gm|typeof p=gm)=>s.command(who,{id:randomUUID(),...data});
  assert.equal(mapFileSchema.safeParse({...map,tiles:[{x:9,y:2,terrain:"stone"}]}).success,false);
  assert.throws(()=>cmd({type:"scene.import",map},p),/GM only/);
  const sceneId=cmd({type:"scene.import",map}).resourceId!;
  assert.equal(s.snapshot(gm).walls[0]!.ax,3.25);assert.equal(s.snapshot(p).scene.fog,true);assert.equal(s.snapshot(p).objects.length,0);
  cmd({type:"fog.reveal",sceneId,cells:[{x:2,y:2},{x:3,y:3}]});assert.equal(s.snapshot(p).objects.length,0);
  cmd({type:"fog.reveal",sceneId,cells:[{x:4,y:3}]});assert.equal(s.snapshot(p).objects.length,1);assert.equal(s.snapshot(p).objects[0]!.name,"Table");
  const object={name:"Rock",kind:"rock",x:1,y:1,width:1,height:1,hidden:false};const objectId=cmd({type:"object.create",sceneId,object}).resourceId!;
  assert.throws(()=>cmd({type:"object.delete",sceneId,objectId},p),/GM only/);
  cmd({type:"map.undo",sceneId});assert.ok(!s.snapshot(gm).objects.some(o=>o.id===objectId));
  cmd({type:"map.redo",sceneId});assert.ok(s.snapshot(gm).objects.some(o=>o.id===objectId));
 }finally{s.close()}
});

test("portable map accepts optional individual vision mode, default remains shared",()=>{
 const s=new Store(":memory:");try{
 const parsed=mapFileSchema.parse({...map,visionMode:"individual"});
 s.command(gm,{type:"scene.import",id:randomUUID(),map:parsed});
 assert.equal(s.snapshot(gm).scene.visionMode,"individual");
 s.command(gm,{type:"scene.import",id:randomUUID(),map});
 assert.equal(s.snapshot(gm).scene.visionMode??"party","party");
 }finally{s.close()}
});
