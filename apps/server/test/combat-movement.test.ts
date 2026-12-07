import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
test("optional combat movement budgets, atomic dash, reset and owner projection",()=>{
 const s=new Store(":memory:");try{
 const run=(data:object,who:typeof gm|typeof p=gm)=>s.command(who,{id:randomUUID(),...data});
 const state=()=>s.snapshot(gm),sceneId=state().scene.id;
 const a=run({type:"token.create",sceneId,token:{name:"Hero",owner:"player",hidden:false,x:1,y:1}}).resourceId!;
 const b=run({type:"token.create",sceneId,token:{name:"Foe",owner:"gm",hidden:false,x:1,y:3}}).resourceId!;
 const combatId=run({type:"combat.setup",sceneId,tokenIds:[a,b],enforceMovement:true}).resourceId!;
 run({type:"combat.initiative",sceneId,combatId,tokenId:a,value:20});run({type:"combat.initiative",sceneId,combatId,tokenId:b,value:10});run({type:"combat.begin",sceneId,combatId});
 const entry=()=>state().combat!.combatants.find(t=>t.tokenId===a)!;
 const context=()=>({sceneId,combatId,tokenId:a,round:state().combat!.round,economyRevision:entry().economyRevision??0});
 const move=(x:number,y=1)=>({type:"token.move",sceneId,tokenId:a,revision:state().tokens.find(t=>t.id===a)!.revision,x,y,movementContext:context()});
 assert.equal(entry().movementRemaining,30);
 assert.equal(s.snapshot(p).combat!.combatants.find(t=>t.tokenId===b)!.movementRemaining,undefined);
 assert.throws(()=>run({...move(5),movementContext:undefined},p),/context changed/);
 assert.throws(()=>run(move(8),p),/budget exceeded/);
 const cmd={id:randomUUID(),...move(5)};assert.deepEqual(s.command(p,cmd),s.command(p,cmd));assert.equal(entry().movementRemaining,10);
 assert.throws(()=>run({...move(8),teleport:true},p),/budget exceeded/);
 run({type:"combat.dash",context:context()},p);assert.equal(entry().movementRemaining,40);assert.equal(entry().economy!.action,0);
 assert.throws(()=>run({type:"combat.dash",context:context()},p),/Action unavailable/);
 run(move(10),p);assert.equal(entry().movementRemaining,15);
 run({type:"combat.next",sceneId,combatId,round:1,turnTokenId:a});
 assert.throws(()=>run(move(11),p),/Not your turn/);
 run({type:"combat.next",sceneId,combatId,round:1,turnTokenId:b});assert.equal(entry().movementRemaining,30);
 run({...move(15),teleport:true,movementContext:undefined});assert.equal(entry().movementRemaining,30);
 }finally{s.close()}
});

test("difficult terrain doubles entry cost and failed movement does not spend budget",()=>{
 const s=new Store(":memory:");try{
 const run=(data:object,who:typeof gm|typeof p=gm)=>s.command(who,{id:randomUUID(),...data});
 const state=()=>s.snapshot(gm),sceneId=state().scene.id;
 const a=run({type:"token.create",sceneId,token:{name:"Hero",owner:"player",hidden:false,x:1,y:1}}).resourceId!;
 const b=run({type:"token.create",sceneId,token:{name:"Foe",owner:"gm",hidden:false,x:1,y:3}}).resourceId!;
 run({type:"map.paintRect",sceneId,from:{x:2,y:1},to:{x:5,y:1},terrain:"difficult"});
 const combatId=run({type:"combat.setup",sceneId,tokenIds:[a,b],enforceMovement:true}).resourceId!;
 run({type:"combat.initiative",sceneId,combatId,tokenId:a,value:20});run({type:"combat.initiative",sceneId,combatId,tokenId:b,value:10});run({type:"combat.begin",sceneId,combatId});
 const entry=()=>state().combat!.combatants.find(t=>t.tokenId===a)!;
 const move=(x:number,y=1)=>({type:"token.move",sceneId,tokenId:a,revision:state().tokens.find(t=>t.id===a)!.revision,x,y,movementContext:{sceneId,combatId,tokenId:a,round:state().combat!.round,economyRevision:entry().economyRevision??0}});
 assert.throws(()=>run(move(5),p),/budget exceeded/);
 assert.equal(entry().movementRemaining,30);
 const cmd={id:randomUUID(),...move(2)};
 assert.deepEqual(s.command(p,cmd),s.command(p,cmd));
 assert.equal(entry().movementRemaining,20);
 run(move(2,2),p);assert.equal(entry().movementRemaining,15);
 }finally{s.close()}
});

test("diagonal movement charges server budget and is GM-only",()=>{
 const s=new Store(":memory:");try{
 const run=(data:object,who:typeof gm|typeof p=gm)=>s.command(who,{id:randomUUID(),...data});
 const state=()=>s.snapshot(gm),sceneId=state().scene.id;
 assert.throws(()=>run({type:"map.movementMode",sceneId,mode:"diagonal-1.5"},p),/GM only/);
 run({type:"map.movementMode",sceneId,mode:"diagonal-1.5"});
 const a=run({type:"token.create",sceneId,token:{name:"Hero",owner:"player",hidden:false,x:1,y:1}}).resourceId!;
 const b=run({type:"token.create",sceneId,token:{name:"Foe",owner:"gm",hidden:false,x:8,y:8}}).resourceId!;
 const combatId=run({type:"combat.setup",sceneId,tokenIds:[a,b],enforceMovement:true}).resourceId!;
 run({type:"combat.initiative",sceneId,combatId,tokenId:a,value:20});run({type:"combat.initiative",sceneId,combatId,tokenId:b,value:10});run({type:"combat.begin",sceneId,combatId});
 assert.throws(()=>run({type:"map.movementMode",sceneId,mode:"orthogonal"}),/End combat/);
 const entry=()=>state().combat!.combatants.find(t=>t.tokenId===a)!;
 run({type:"token.move",sceneId,tokenId:a,revision:0,x:3,y:3,movementContext:{sceneId,combatId,tokenId:a,round:state().combat!.round,economyRevision:entry().economyRevision??0}},p);
 assert.equal(entry().movementRemaining,15);
 }finally{s.close()}
});
