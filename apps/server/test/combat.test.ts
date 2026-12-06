import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
test("initiative, turn revisions and hidden combatants",()=>{
 const s=new Store(":memory:");
 const run=(type:string,payload:object={},who:typeof gm|typeof p=gm)=>s.command(who,{type,id:randomUUID(),...payload});
 try{
  const sceneId=s.snapshot(gm).scene.id;
  const tokenId=run("token.create",{sceneId,token:{name:"Hero",owner:"player",hidden:false,x:1,y:1}}).resourceId!;
  const hidden=run("token.create",{sceneId,token:{name:"Secret monster",owner:"gm",hidden:true,x:3,y:3}}).resourceId!;
  const combatId=run("combat.setup",{sceneId,tokenIds:[tokenId,hidden]}).resourceId!;
  assert.throws(()=>run("combat.initiative",{sceneId,combatId,tokenId,value:99},p),/forbidden/);
  run("combat.initiative",{sceneId,combatId,tokenId},p);
  assert.throws(()=>run("combat.initiative",{sceneId,combatId,tokenId},p),/already rolled/);
  run("combat.initiative",{sceneId,combatId,tokenId,value:10});
  run("combat.initiative",{sceneId,combatId,tokenId:hidden,value:20});
  run("combat.begin",{sceneId,combatId});
  assert.equal(s.snapshot(gm).combat?.turnTokenId,hidden);
  assert.equal(s.snapshot(p).combat?.turnTokenId,null);
  assert.equal(s.snapshot(p).combat?.combatants.length,1);
  assert.ok(!JSON.stringify(s.snapshot(p)).includes(hidden));
  run("combat.next",{sceneId,combatId,round:1,turnTokenId:hidden});
  assert.equal(s.snapshot(p).combat?.turnTokenId,tokenId);
  assert.throws(()=>run("combat.next",{sceneId,combatId,round:1,turnTokenId:hidden}),/Turn changed/);
  run("combat.next",{sceneId,combatId,round:1,turnTokenId:tokenId});
  assert.equal(s.snapshot(gm).combat?.round,2);
  assert.throws(()=>run("token.delete",{sceneId,tokenId}),/End combat/);
  run("combat.end",{sceneId,combatId});run("token.delete",{sceneId,tokenId});assert.equal(s.snapshot(gm).tokens.length,1);
 }finally{s.close()}
});
