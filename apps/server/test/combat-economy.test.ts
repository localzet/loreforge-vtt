import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const,q={id:"player:q",role:"player"} as const;
test("action economy ownership, turn boundaries, reaction refresh and idempotency",()=>{
 const s=new Store(":memory:");
 const run=(type:string,payload:object={},who:typeof gm|typeof p|typeof q=gm)=>s.command(who,{type,id:randomUUID(),...payload});
 try{
 const sceneId=s.snapshot(gm).scene.id;
 const a=run("token.create",{sceneId,token:{name:"Hero",owner:"player",hidden:false,x:1,y:1}}).resourceId!;
 const b=run("token.create",{sceneId,token:{name:"Foe",owner:"gm",hidden:true,x:2,y:2}}).resourceId!;
 const combatId=run("combat.setup",{sceneId,tokenIds:[a,b]}).resourceId!;
 run("combat.initiative",{sceneId,combatId,tokenId:a,value:10});
 run("combat.initiative",{sceneId,combatId,tokenId:b,value:20});
 run("combat.begin",{sceneId,combatId});
 const entry=()=>s.snapshot(gm).combat!.combatants.find(x=>x.tokenId===a)!;
 const change=(kind:string,delta:number=-1)=>({sceneId,combatId,tokenId:a,round:s.snapshot(gm).combat!.round,economyRevision:entry().economyRevision,kind,delta});
 assert.throws(()=>run("combat.economy",change("action"),p),/Not your turn/);
 assert.throws(()=>run("combat.economy",change("reaction"),q),/unavailable/);
 const cmd={id:randomUUID(),type:"combat.economy",...change("reaction")};
 const receipt=s.command(p,cmd);assert.deepEqual(s.command(p,cmd),receipt);
 assert.equal(entry().economy!.reaction,0);
 assert.throws(()=>s.command(p,{...cmd,id:randomUUID()}),/changed/);
 assert.throws(()=>run("combat.economy",change("reaction",1),p),/Only GM/);
 assert.throws(()=>run("combat.economy",change("reaction"),p),/limit/);
 run("combat.next",{sceneId,combatId,round:1,turnTokenId:b});
 assert.equal(entry().economy!.reaction,1);
 run("combat.economy",change("action"),p);assert.equal(entry().economy!.action,0);
 run("combat.economy",change("action",1));assert.equal(entry().economy!.action,1);
 assert.ok(!JSON.stringify(s.snapshot(p)).includes(b));
 run("combat.next",{sceneId,combatId,round:1,turnTokenId:a});
 assert.throws(()=>run("combat.economy",change("bonus"),p),/Not your turn/);
 }finally{s.close()}
});
