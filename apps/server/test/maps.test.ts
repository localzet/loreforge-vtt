import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
test("scene archives stay private, fog and closed doors gate player movement",()=>{
 const s=new Store(":memory:");
 const run=(type:string,payload:object={},who=gm)=>s.command(who,{type,id:randomUUID(),...payload});
 try{
  const first=s.snapshot(gm).scene.id;
  const scene=run("scene.create",{name:"Vault",width:6,height:6}).resourceId!;
  const token=run("token.create",{sceneId:scene,token:{name:"Player",owner:"player",hidden:false,x:1,y:2}}).resourceId!;
  run("tile.paint",{sceneId:scene,x:4,y:2,terrain:"grass"});
  const wall=run("wall.create",{sceneId:scene,wall:{ax:3,ay:0,bx:3,by:6,door:true,open:false}}).resourceId!;
  run("fog.configure",{sceneId:scene,enabled:true,visionRadius:6});
  assert.equal(s.snapshot(p).tiles.length,0);assert.equal(s.snapshot(p).scenes.length,1);
  assert.throws(()=>s.command(p,{type:"token.move",id:randomUUID(),sceneId:scene,tokenId:token,revision:0,x:4,y:2}),/No traversable path/);
  run("wall.toggle",{sceneId:scene,wallId:wall});
  s.command(p,{type:"token.move",id:randomUUID(),sceneId:scene,tokenId:token,revision:0,x:4,y:2});
  assert.equal(s.snapshot(p).tiles.length,1);
  run("scene.activate",{sceneId:first});assert.equal(s.snapshot(p).tokens.length,0);assert.equal(s.snapshot(gm).scenes.length,2);
  assert.ok(!JSON.stringify(s.snapshot(p)).includes("Vault"));
  run("scene.activate",{sceneId:scene});assert.equal(s.snapshot(p).tokens[0]?.x,4);
 }finally{s.close()}
});
