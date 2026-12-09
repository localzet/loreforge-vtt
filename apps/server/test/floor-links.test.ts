import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,player={id:"player",role:"player"} as const;
test("floor transfer keeps token identity, is GM-only and does not duplicate tokens",()=>{
 const s=new Store(":memory:");
 const run=(type:string,payload:object={},who:typeof gm|typeof player=gm)=>s.command(who,{type,id:randomUUID(),...payload});
 try{
 const lower=s.snapshot(gm).scene.id,upper=run("scene.create",{name:"Upper",width:8,height:8}).resourceId!;
 run("scene.activate",{sceneId:lower});
 const t=run("token.create",{sceneId:lower,token:{name:"Hero",x:2,y:2,owner:"player",hidden:false}}).resourceId!;
 const link=run("floorLink.create",{sceneId:lower,link:{name:"Stairs",from:{sceneId:lower,x:2,y:2},to:{sceneId:upper,x:3,y:3}}}).resourceId!;
 assert.equal(s.snapshot(player).floorLinks?.length,0);
 const move={sceneId:lower,linkId:link,tokens:[{id:t,revision:0}]};
 assert.throws(()=>run("floorLink.travel",move,player),/GM only/);
 assert.throws(()=>run("floorLink.travel",{...move,tokens:[{id:t,revision:99}]}),/current/);
 assert.equal(s.snapshot(gm).scene.id,lower);
 run("floorLink.travel",move);const after=s.snapshot(gm);assert.equal(after.scene.id,upper);assert.equal(after.tokens[0]?.id,t);assert.equal(after.tokens[0]?.revision,1);assert.equal(after.tokens[0]?.x,3);
 run("floorLink.travel",{sceneId:upper,linkId:link,tokens:[{id:t,revision:1}]});assert.equal(s.snapshot(gm).scene.id,lower);assert.equal(s.snapshot(gm).tokens[0]?.revision,2);
 run("scene.activate",{sceneId:upper});assert.equal(s.snapshot(gm).tokens.length,0);
 }finally{s.close()}
});


test("party transfer is atomic when every landing cell around the portal is sealed",async()=>{
 const s=new Store(":memory:");
 const run=(type:string,payload:object={},who:typeof gm|typeof player=gm)=>s.command(who,{type,id:randomUUID(),...payload});
 try{
  const lower=s.snapshot(gm).scene.id,upper=run("scene.create",{name:"Sealed vault",width:8,height:8}).resourceId!;
  for(let y=2;y<=4;y++)for(let x=2;x<=4;x++)if(x!==3||y!==3)run("tile.paint",{sceneId:upper,x,y,terrain:"wall"});
  run("scene.activate",{sceneId:lower});
  const first=run("token.create",{sceneId:lower,token:{name:"Hero A",owner:"player",hidden:false,x:2,y:2}}).resourceId!;
  const second=run("token.create",{sceneId:lower,token:{name:"Hero B",owner:"player",hidden:false,x:3,y:2}}).resourceId!;
  const link=run("floorLink.create",{sceneId:lower,link:{name:"Sealed stairs",from:{sceneId:lower,x:2,y:2},to:{sceneId:upper,x:3,y:3}}}).resourceId!;
  assert.throws(()=>run("floorLink.travel",{sceneId:lower,linkId:link,tokens:[{id:first,revision:0},{id:second,revision:0}]}),/Not enough landing cells/);
  const current=s.snapshot(gm);assert.equal(current.scene.id,lower);assert.equal(current.tokens.length,2);assert.deepEqual(current.tokens.map(t=>t.id).sort(),[first,second].sort());
  const state=await s.exportState(gm);assert.equal(state.archives.find(a=>a.scene.id===upper)?.tokens.length,0);
 }finally{s.close()}
});
