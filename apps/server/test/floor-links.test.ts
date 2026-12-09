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
