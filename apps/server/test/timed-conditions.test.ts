import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {defaultVitals,effectiveConditions} from "@loreforge/contracts";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
test("round-based conditions expire independently of manual conditions",{timeout:10000},()=>{
 const s=new Store(":memory:");try{
 const run=(data:object,who:typeof gm|typeof p=gm)=>s.command(who,{id:randomUUID(),...data});
 const state=()=>s.snapshot(gm),sceneId=state().scene.id;
 const sheet={name:"Hero",ruleset:"dnd5e-2024",owner:"player",level:5,className:"Wizard",abilities:{str:10,dex:10,con:10,int:16,wis:10,cha:10},skills:{},savingThrows:[],hp:30,maxHp:30,armorClass:12,speed:30,inventory:[],spells:[],notes:"",vitals:{...defaultVitals(),conditions:["prone"]}};
 const a=run({type:"character.create",sheet}).resourceId!,b=run({type:"character.create",sheet:{...sheet,name:"Caster",owner:"gm"}}).resourceId!;
 const ta=run({type:"token.create",sceneId,token:{name:"Hero",owner:"player",hidden:false,x:1,y:1,actorId:a}}).resourceId!,tb=run({type:"token.create",sceneId,token:{name:"Caster",owner:"gm",hidden:false,x:2,y:1,actorId:b}}).resourceId!;
 const ruleId=run({type:"rule.save",rule:{name:"Timed",description:"",edition:"dnd5e-2024",concentration:false,effects:[{kind:"condition",condition:"prone",operation:"add",when:"always",durationRounds:1},{kind:"condition",condition:"stunned",operation:"add",when:"always",durationRounds:2}]}}).resourceId!;
 const actor=(id:string)=>state().characters.find(x=>x.id===id)!;
 const cast=()=>({type:"rule.execute",ruleId,ruleRevision:0,actorId:b,revision:actor(b).revision,targets:[{actorId:a,revision:actor(a).revision,mode:"normal"}]});
 assert.throws(()=>run(cast()),/active combat/);
 const combatId=run({type:"combat.setup",sceneId,tokenIds:[ta,tb]}).resourceId!;
 run({type:"combat.initiative",sceneId,combatId,tokenId:tb,value:20});run({type:"combat.initiative",sceneId,combatId,tokenId:ta,value:10});run({type:"combat.begin",sceneId,combatId});
 const cmd={id:randomUUID(),...cast()};assert.deepEqual(s.command(gm,cmd),s.command(gm,cmd));assert.deepEqual(actor(a).timedConditions?.map(e=>e.remainingRounds),[1,2]);assert.ok(effectiveConditions(actor(a)).includes("stunned"));
 const step=()=>{const c=state().combat!;run({type:"combat.next",sceneId,combatId,round:c.round,turnTokenId:c.turnTokenId})};
 step();const e=state().combat!.combatants.find(t=>t.tokenId===ta)!;assert.throws(()=>run({type:"combat.economy",sceneId,combatId,tokenId:ta,round:1,economyRevision:e.economyRevision,kind:"action",delta:-1},p),/cannot act/);
 step();assert.deepEqual(actor(a).timedConditions?.map(e=>e.condition),["stunned"]);assert.ok(effectiveConditions(actor(a)).includes("prone"));
 const {id,revision,timedConditions,...updated}=actor(a);run({type:"character.update",actorId:id,revision,sheet:{...updated,notes:"Changed notes"}},p);assert.equal(actor(a).timedConditions?.length,1);
 step();step();assert.equal(actor(a).timedConditions?.length,0);assert.deepEqual(effectiveConditions(actor(a)),["prone"]);
 run(cast());run({type:"combat.end",sceneId,combatId});assert.equal(actor(a).timedConditions?.length,0);
 }finally{s.close()}
});
