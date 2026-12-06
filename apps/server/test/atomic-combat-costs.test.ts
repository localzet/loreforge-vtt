import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {defaultVitals} from "@loreforge/contracts";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const;
test("saved combat costs are atomic, bound to source token and revision, and deduplicated",()=>{
 const s=new Store(":memory:");
 try{
 const run=(data:object)=>s.command(gm,{id:randomUUID(),...data});
 const state=()=>s.snapshot(gm);
 const sheet={name:"Hero",ruleset:"dnd5e-2024",owner:"player",level:5,className:"Wizard",abilities:{str:10,dex:10,con:10,int:16,wis:10,cha:10},skills:{},savingThrows:[],hp:30,maxHp:30,armorClass:12,speed:30,inventory:[],spells:[],notes:"",vitals:{...defaultVitals(),slots:[{level:1,max:1,used:0}]},attacks:[{key:"sword",name:"Sword",ability:"str",proficient:true,attackBonus:0,damageCount:1,damageSides:6,damageBonus:0,addAbilityToDamage:true,damageType:"slashing",actionCost:"action"}]};
 const a=run({type:"character.create",sheet}).resourceId!,b=run({type:"character.create",sheet:{...sheet,name:"Target",owner:"gm"}}).resourceId!;
 const sceneId=state().scene.id;
 const ta=run({type:"token.create",sceneId,token:{name:"Hero",owner:"player",hidden:false,x:1,y:1,actorId:a}}).resourceId!;
 const tb=run({type:"token.create",sceneId,token:{name:"Target",owner:"gm",hidden:false,x:2,y:2,actorId:b}}).resourceId!;
 const combatId=run({type:"combat.setup",sceneId,tokenIds:[ta,tb]}).resourceId!;
 run({type:"combat.initiative",sceneId,combatId,tokenId:ta,value:20});run({type:"combat.initiative",sceneId,combatId,tokenId:tb,value:10});run({type:"combat.begin",sceneId,combatId});
 const ref=()=>({sceneId,combatId,tokenId:ta,round:state().combat!.round,economyRevision:state().combat!.combatants.find(t=>t.tokenId===ta)!.economyRevision??0});
 const actor=(id:string)=>state().characters.find(x=>x.id===id)!;
 const ruleId=run({type:"rule.save",rule:{name:"Spell",description:"",edition:"dnd5e-2024",actionCost:"action",concentration:false,cost:{resource:{kind:"slot",level:1},amount:1},effects:[{kind:"damage",formula:"1d4",damageType:"fire",onSave:"full"}]}}).resourceId!;
 const spell=()=>({type:"rule.execute",ruleId,ruleRevision:0,actorId:a,revision:actor(a).revision,targets:[{actorId:b,revision:actor(b).revision,mode:"normal"}],combatCost:ref()});
 assert.throws(()=>run({...spell(),combatCost:undefined}),/context changed/);
 assert.throws(()=>run({...spell(),combatCost:{...ref(),tokenId:tb}}),/does not represent/);
 const cmd={id:randomUUID(),...spell()};const receipt=s.command(gm,cmd);assert.deepEqual(s.command(gm,cmd),receipt);
 assert.equal(state().combat!.combatants[0]!.economy!.action,0);assert.equal(actor(a).vitals!.slots[0]!.used,1);
 assert.throws(()=>run(spell()),/Action unavailable/);
 run({type:"combat.economy",...ref(),kind:"action",delta:1});
 const before=state();assert.throws(()=>run(spell()),/resource|slot/i);assert.deepEqual(state(),before);
 const attack={type:"character.attack",actorId:a,revision:actor(a).revision,targetId:b,targetRevision:actor(b).revision,attackKey:"sword",mode:"normal",cover:0,combatCost:ref()};
 const attackCmd={id:randomUUID(),...attack};const result=s.command(gm,attackCmd);assert.deepEqual(s.command(gm,attackCmd),result);
 assert.equal(state().combat!.combatants[0]!.economy!.action,0);
 }finally{s.close()}
});
