import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
test("batch transforms are atomic, preserve identities, validate bounds and remain GM-only",()=>{
 const s=new Store(":memory:");try{
 const run=(data:object,who:typeof gm|typeof p=gm)=>s.command(who,{id:randomUUID(),...data});
 const sceneId=run({type:"scene.create",name:"Batch",width:8,height:8}).resourceId!;
 const first={name:"Table",kind:"table",x:1,y:1,width:2,height:1,hidden:false},second={...first,name:"Chair",kind:"chair",x:3,y:2,width:1,height:1};
 const a=run({type:"object.create",sceneId,object:first}).resourceId!,b=run({type:"object.create",sceneId,object:second}).resourceId!;
 const batch=(operation:object,objectIds=[a,b],who:typeof gm|typeof p=gm)=>run({type:"object.batch",sceneId,objectIds,operation},who);
 assert.throws(()=>batch({kind:"move",dx:1,dy:0},[a,b],p),/GM only/);
 assert.throws(()=>batch({kind:"move",dx:1,dy:0},[a,a]),/Duplicate/);
 assert.throws(()=>batch({kind:"delete"},[a,randomUUID()]),/unavailable/);
 const initial=s.snapshot(gm).objects;
 assert.throws(()=>batch({kind:"move",dx:7,dy:0}),/outside scene/);assert.deepEqual(s.snapshot(gm).objects,initial);
 batch({kind:"rotate"});let objects=s.snapshot(gm).objects;
 assert.deepEqual(objects.map(o=>[o.id,o.x,o.y,o.width,o.height,o.rotation]),[[a,2,1,1,2,90],[b,1,3,1,1,90]]);
 batch({kind:"mirror",axis:"x"});objects=s.snapshot(gm).objects;assert.deepEqual(objects.map(o=>[o.x,o.flipY]),[[1,true],[2,true]]);
 batch({kind:"layer",layer:"overlay"});batch({kind:"visibility",hidden:true});
 assert.equal(s.snapshot(p).objects.length,0);assert.ok(s.snapshot(gm).objects.every(o=>o.layer==="overlay"));
 const command={type:"object.batch",id:randomUUID(),sceneId,objectIds:[a,b],operation:{kind:"duplicate",dx:2,dy:0}};
 const receipt=s.command(gm,command);assert.deepEqual(s.command(gm,command),receipt);assert.equal(s.snapshot(gm).objects.length,4);
 run({type:"map.undo",sceneId});assert.equal(s.snapshot(gm).objects.length,2);
 run({type:"map.redo",sceneId});assert.equal(s.snapshot(gm).objects.length,4);
 batch({kind:"delete"});assert.equal(s.snapshot(gm).objects.length,2);run({type:"map.undo",sceneId});assert.equal(s.snapshot(gm).objects.length,4);
 }finally{s.close()}
});
