import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {defaultVitals,reconcileHitDice,summarizeHitDice,vitalsSchema} from "@loreforge/contracts";
import type {Character,Command,Roll} from "@loreforge/contracts";
import {applyCharacterRule,resolveAttack} from "../src/character-rules.js";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
const actor=():Character=>({id:randomUUID(),revision:0,name:"Hero",ruleset:"dnd5e-2024",owner:"player",level:5,className:"Cleric",abilities:{str:10,dex:10,con:14,int:10,wis:16,cha:10},skills:{},savingThrows:["con"],hp:20,maxHp:20,armorClass:15,speed:30,inventory:[],spells:[],notes:"",vitals:{...defaultVitals(),temporaryHp:3,resistances:["fire"],slots:[{level:1,max:4,used:2}],hitDice:{sides:8,max:5,used:3},resources:[{key:"channel",name:"Channel",max:2,used:2,reset:"short"}]}});
type Rule=Parameters<typeof applyCharacterRule>[2];type WithoutRef<T>=T extends unknown?Omit<T,"id"|"actorId"|"revision">:never;
test("damage, immunity, temporary HP, death saves, rest and resources",()=>{
 const a=actor(),rolls:Roll[]=[];
 const run=(c:WithoutRef<Rule>,who=gm,die=10)=>applyCharacterRule(a,who,{...c,id:randomUUID(),actorId:a.id,revision:a.revision} as Rule,rolls,()=>die);
 run({type:"character.damage",amount:11,damageType:"fire",critical:false});assert.equal(a.hp,18);assert.equal(a.vitals!.temporaryHp,0);
 run({type:"character.rest",rest:"short",hitDice:1},gm,4);assert.equal(a.hp,20);assert.equal(a.vitals!.resources[0]!.used,0);assert.equal(a.vitals!.hitDice.used,4);
 run({type:"character.spend",resource:{kind:"slot",level:1},amount:1});assert.equal(a.vitals!.slots[0]!.used,3);
 run({type:"character.rest",rest:"long",hitDice:0});assert.equal(a.vitals!.slots[0]!.used,0);assert.equal(a.vitals!.hitDice.used,0);
 a.ruleset="dnd5e-2014";a.vitals!.hitDice.used=4;run({type:"character.rest",rest:"long",hitDice:0});assert.equal(a.vitals!.hitDice.used,2);
 run({type:"character.damage",amount:20,damageType:"slashing",critical:false});assert.equal(a.hp,0);
 run({type:"character.deathSave"},gm,1);assert.equal(a.vitals!.deathFailures,2);
 run({type:"character.deathSave"},gm,20);assert.equal(a.hp,1);assert.equal(a.vitals!.deathFailures,0);
 run({type:"character.concentration",spell:"Bless"});run({type:"character.concentrationSave",damage:30},gm,1);assert.equal(a.vitals!.concentrating,"");
});
test("rules commands enforce ownership and revisions",()=>{
 const s=new Store(":memory:");try{
 const {id,revision,...sheet}=actor();const actorId=s.command(gm,{type:"character.create",id:randomUUID(),sheet}).resourceId!;
 const damage={type:"character.damage",id:randomUUID(),actorId,revision:0,amount:10,damageType:"fire",critical:false};
 assert.throws(()=>s.command(p,damage),/GM only/);
 const first=s.command(gm,damage);assert.deepEqual(s.command(gm,damage),first);
 assert.throws(()=>s.command(gm,{...damage,id:randomUUID()}),/Stale/);
 assert.equal(s.snapshot(p).characters[0]!.hp,18);
 }finally{s.close()}
});

test("saved attacks use server modifiers, natural 1/20, cover and typed damage",()=>{
 const a=actor(),b=actor(),rolls:Roll[]=[];
 a.attacks=[{key:"sword",name:"Sword",ability:"str",proficient:true,attackBonus:0,damageCount:1,damageSides:8,damageBonus:2,addAbilityToDamage:true,damageType:"fire"}];
 a.abilities.str=16;
 b.armorClass=18;
 const command=():Extract<Command,{type:"character.attack"}>=>({type:"character.attack",id:randomUUID(),actorId:a.id,revision:a.revision,targetId:b.id,targetRevision:b.revision,attackKey:"sword",mode:"normal",cover:0});
 assert.throws(()=>resolveAttack(a,b,p,command(),rolls,()=>20),/GM only/);
 resolveAttack(a,b,gm,command(),rolls,()=>1);assert.equal(b.hp,20);assert.equal(rolls.length,1);
 resolveAttack(a,b,gm,{...command(),cover:5},rolls,()=>12);assert.equal(b.hp,20);
 resolveAttack(a,b,gm,command(),rolls,sides=>sides===20?20:5);
 // 2d8 + STR 3 + bonus 2 = 15, resistance floors to 7, 3 temporary HP absorb 3.
 assert.equal(b.hp,16);assert.equal(b.vitals!.temporaryHp,0);assert.equal(rolls.at(-1)!.total,15);assert.equal(rolls.at(-1)!.values.length,2);
});

test("mixed hit dice spend atomically and restore by edition with legacy compatibility",()=>{
 const a=actor(),rolls:Roll[]=[];a.hp=1;
 a.vitals!.hitDicePools=[{sides:6,max:2,used:1},{sides:10,max:3,used:1}];
 a.vitals!.hitDice={sides:6,max:5,used:2};
 const run=(c:WithoutRef<Rule>,random:(sides:number)=>number=s=>s)=>applyCharacterRule(a,gm,{...c,id:randomUUID(),actorId:a.id,revision:a.revision} as Rule,rolls,random);
 const before=structuredClone(a);let draws=0;
 assert.throws(()=>run({type:"character.rest",rest:"short",hitDice:0,hitDiceBySize:[{sides:6,count:1},{sides:10,count:3}]},s=>{draws++;return s}),/Insufficient/);
 assert.equal(draws,0);assert.deepEqual(a,before);assert.equal(rolls.length,0);
 assert.throws(()=>run({type:"character.rest",rest:"short",hitDice:1}),/Choose hit dice by size/);
 run({type:"character.rest",rest:"short",hitDice:0,hitDiceBySize:[{sides:6,count:1},{sides:10,count:1}]});
 assert.equal(a.hp,20);assert.deepEqual(rolls.map(r=>[r.sides,r.total]),[[6,8],[10,12]]);
 assert.deepEqual(a.vitals!.hitDicePools!.map(p=>p.used),[2,2]);assert.equal(a.vitals!.hitDice.used,4);
 a.ruleset="dnd5e-2014";
 assert.throws(()=>run({type:"character.rest",rest:"long",hitDice:0,hitDiceBySize:[{sides:6,count:1}]}),/full recoverable/);
 run({type:"character.rest",rest:"long",hitDice:0,hitDiceBySize:[{sides:6,count:2}]});
 assert.deepEqual(a.vitals!.hitDicePools!.map(p=>p.used),[0,2]);assert.equal(a.vitals!.hitDice.used,2);
 a.ruleset="dnd5e-2024";run({type:"character.rest",rest:"long",hitDice:0});
 assert.deepEqual(a.vitals!.hitDicePools!.map(p=>p.used),[0,0]);assert.equal(a.vitals!.hitDice.used,0);
});
test("mixed hit dice schema, reconciliation and durable rest receipt",()=>{
 const s=new Store(":memory:");try{
 const {id,revision,...sheet}=actor();sheet.hp=1;
 sheet.vitals!.hitDicePools=reconcileHitDice([sheet.vitals!.hitDice],[{sides:6,count:2},{sides:10,count:3}]);
 sheet.vitals!.hitDice=summarizeHitDice(sheet.vitals!.hitDicePools);
 assert.equal(sheet.vitals!.hitDice.used,3);
 assert.equal(vitalsSchema.safeParse({...sheet.vitals,hitDice:{...sheet.vitals!.hitDice,used:0}}).success,false);
 const actorId=s.command(gm,{type:"character.create",id:randomUUID(),sheet}).resourceId!;
 const cmd={type:"character.rest",id:randomUUID(),actorId,revision:0,rest:"short",hitDice:0,hitDiceBySize:[{sides:10,count:1}]};
 assert.throws(()=>s.command(p,cmd),/GM adjudicates/);
 const first=s.command(gm,cmd);assert.deepEqual(s.command(gm,cmd),first);
 const v=s.snapshot(gm).characters[0]!.vitals!;
 assert.equal(v.hitDice.used,4);assert.deepEqual(v.hitDicePools!.map(p=>p.used),[2,2]);
 assert.equal(s.snapshot(gm).rolls.length,1);assert.equal(s.snapshot(p).rolls.length,0);
 }finally{s.close()}
});
