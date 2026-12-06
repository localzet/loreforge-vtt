import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {defaultVitals} from "@loreforge/contracts";
import type {Character,RuleDefinition,Roll,Command} from "@loreforge/contracts";
import {executeRule} from "../src/rule-engine.js";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
const actor=(name:string):Character=>({id:randomUUID(),revision:0,name,owner:"player",ruleset:"dnd5e-2024",level:5,className:"Wizard",abilities:{str:10,dex:10,con:10,int:16,wis:10,cha:10},skills:{},savingThrows:[],hp:30,maxHp:30,armorClass:12,speed:30,inventory:[],spells:[],notes:"",vitals:{...defaultVitals(),slots:[{level:3,max:2,used:0}]}});
const rule=():RuleDefinition=>({id:randomUUID(),revision:0,name:"Test spell",description:"",edition:"dnd5e-2024",save:{ability:"dex",dc:{kind:"spell",ability:"int"}},cost:{resource:{kind:"slot",level:3},amount:1},concentration:true,effects:[{kind:"damage",formula:"4d6",damageType:"fire",onSave:"half"},{kind:"condition",condition:"prone",operation:"add",when:"failure"}]});
test("multi-target save, single damage roll, cost, concentration and conditions",()=>{
 const a=actor("Source"),b=actor("Fail"),c=actor("Pass"),r=rule(),rolls:Roll[]=[];
 c.vitals!.resistances=["fire"];
 const command:Extract<Command,{type:"rule.execute"}>={type:"rule.execute",id:randomUUID(),ruleId:r.id,ruleRevision:0,actorId:a.id,revision:0,targets:[b,c].map(x=>({actorId:x.id,revision:x.revision,mode:"normal"}))};
 let n=0;executeRule(r,[a,b,c],gm,command,rolls,sides=>sides===20?(n++===0?5:18):4);
 assert.equal(a.vitals!.slots[0]!.used,1);assert.equal(a.vitals!.concentrating,r.name);assert.equal(b.hp,14);assert.equal(c.hp,26);assert.deepEqual(b.vitals!.conditions,["prone"]);assert.deepEqual(c.vitals!.conditions,[]);assert.equal(rolls.length,3);assert.ok(rolls.every(r=>r.private));
 assert.throws(()=>executeRule(r,[a,b,c],p,command,rolls),/GM only/);
 assert.throws(()=>executeRule(r,[a,b,c],gm,command,rolls),/changed/);
});
test("rule persistence, invalid formula rollback, revision and GM-only visibility",()=>{
 const s=new Store(":memory:");try{
 const {id,revision,...input}=rule();
 const run=(data:object,who:typeof gm|typeof p=gm)=>s.command(who,{id:randomUUID(),...data});
 assert.throws(()=>run({type:"rule.save",rule:input},p),/GM only/);
 assert.throws(()=>run({type:"rule.save",rule:{...input,effects:[{kind:"damage",formula:"eval()",damageType:"fire",onSave:"none"}]}}),/Invalid formula/);
 const ruleId=run({type:"rule.save",rule:input}).resourceId!;assert.equal(s.snapshot(gm).rules.length,1);assert.equal(s.snapshot(p).rules.length,0);
 run({type:"rule.save",ruleId,revision:0,rule:{...input,name:"Renamed"}});assert.equal(s.snapshot(gm).rules[0]!.revision,1);
 assert.throws(()=>run({type:"rule.delete",ruleId,revision:0}),/Stale/);
 run({type:"rule.delete",ruleId,revision:1});assert.equal(s.snapshot(gm).rules.length,0);
 }finally{s.close()}
});
