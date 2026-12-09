import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,player={id:"player",role:"player"} as const;
test("GM stack import is atomic, bounded, and hides archived maps from players",()=>{
 const store=new Store(":memory:");
 try{
  const original=store.snapshot(gm),maps=["Lower","Main","Upper"].map(name=>({format:"loreforge-map",version:1,name,width:8,height:8,cellFeet:5,visionRadius:5,tiles:[{x:2,y:2,terrain:"stone"}],walls:[],lights:[],objects:[{name:"Chest",kind:"crate",modelKey:"chest",x:2,y:2,width:1,height:1,hidden:false}]}));
  const command={type:"scene.importStack",id:randomUUID(),sceneId:original.scene.id,maps,activeIndex:1};
  assert.throws(()=>store.command(player,command),/GM only/);
  assert.throws(()=>store.command(gm,{...command,id:randomUUID(),activeIndex:4}),/Invalid active floor/);
  assert.equal(store.snapshot(gm).scenes.length,original.scenes.length);
  const receipt=store.command(gm,command),after=store.snapshot(gm);
  assert.equal(after.scene.id,receipt.resourceId);assert.equal(after.scene.name,"Main");assert.equal(after.scene.fog,true);
  assert.equal(after.scenes.length,original.scenes.length+3);assert.equal(after.objects[0]?.modelKey,"chest");
  assert.equal(store.snapshot(player).scenes.length,1);assert.equal(store.snapshot(player).objects.length,0);
  assert.equal(store.command(gm,command).resourceId,receipt.resourceId);assert.equal(store.snapshot(gm).scenes.length,4);
  store.command(gm,{type:"scene.activate",id:randomUUID(),sceneId:original.scene.id});
  assert.equal(store.snapshot(gm).scene.id,original.scene.id);
 }finally{store.close()}
});
