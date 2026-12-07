import {randomInt,randomUUID} from "node:crypto";
import {defaultVitals,effectiveConditions,summarizeHitDice} from "@loreforge/contracts";
import type {Character,Command,Principal,Roll,Vitals,HitDicePool} from "@loreforge/contracts";
import {DomainError} from "./domain.js";
type RuleCommand=Extract<Command,{type:"character.damage"|"character.rest"|"character.deathSave"|"character.spend"|"character.concentration"|"character.concentrationSave"}>;
type Rng=(sides:number)=>number;
const rng:Rng=sides=>randomInt(1,sides+1);
const con=(a:Character)=>Math.floor((a.abilities.con-10)/2);
const resetDeath=(v:Vitals)=>{v.deathSuccesses=0;v.deathFailures=0;v.stable=false};
export function applyCharacterRule(a:Character,p:Principal,c:RuleCommand,rolls:Roll[],random:Rng=rng){
 if(p.role!=="gm"&&p.id!==a.owner)throw new DomainError(403,"Character unavailable");
 if(a.revision!==c.revision)throw new DomainError(409,"Stale character revision");
 const v=a.vitals??(a.vitals=defaultVitals());
 if(v.dead&&c.type!=="character.concentration")throw new DomainError(409,"Character is dead; GM must adjudicate revival");
 const record=(label:string,sides:number,values:number[],modifier:number,total:number)=>rolls.push({id:randomUUID(),by:p.id,sides,values,modifier,total,private:true,at:new Date().toISOString(),label:a.name+": "+label});
 switch(c.type){
 case "character.damage":{
  if(p.role!=="gm")throw new DomainError(403,"GM only");
  let damage=c.amount;if(v.immunities.includes(c.damageType))damage=0;
  else{if(v.resistances.includes(c.damageType))damage=Math.floor(damage/2);if(v.vulnerabilities.includes(c.damageType))damage*=2}
  const absorbed=Math.min(v.temporaryHp,damage);v.temporaryHp-=absorbed;damage-=absorbed;
  const before=a.hp;a.hp=Math.max(0,before-damage);
  if(damage>0&&a.hp===0){
   v.concentrating="";
   if(damage-before>=a.maxHp){v.dead=true;v.stable=false}
   else if(before===0){v.stable=false;v.deathFailures=Math.min(3,v.deathFailures+(c.critical?2:1));if(v.deathFailures===3)v.dead=true}
   else resetDeath(v);
  }break;
 }
 case "character.rest":{
  if(p.role!=="gm")throw new DomainError(403,"GM adjudicates rest");
  if(a.hp===0)throw new DomainError(409,"Resolve unconsciousness before resting");
  const pools:HitDicePool[]=v.hitDicePools??[v.hitDice];
  const selection=c.hitDiceBySize;
  if(selection&&c.hitDice!==0)throw new DomainError(400,"Choose one hit dice selection format");
  const selected=(recover:boolean)=>{
   const list=selection??(c.hitDice?[{sides:pools[0]!.sides,count:c.hitDice}]:[]);
   if(!recover&&!selection&&c.hitDice&&pools.length>1)throw new DomainError(400,"Choose hit dice by size");
   if(new Set(list.map(x=>x.sides)).size!==list.length||list.some(x=>!Number.isInteger(x.count)||x.count<1))throw new DomainError(400,"Invalid hit dice selection");
   return list.map(x=>{
    const pool=pools.find(p=>p.sides===x.sides);
    if(!pool||x.count>(recover?pool.used:pool.max-pool.used))throw new DomainError(409,recover?"Insufficient spent hit dice":"Insufficient hit dice");
    return {pool,count:x.count};
   });
  };
  if(c.rest==="long"){
   if(c.hitDice!==0)throw new DomainError(400,"No hit dice expenditure on long rest");
   const total=summarizeHitDice(pools),limit=Math.min(total.used,a.ruleset==="dnd5e-2024"?total.max:Math.max(1,Math.floor(total.max/2)));
   if(selection){
    if(a.ruleset==="dnd5e-2024")throw new DomainError(400,"2024 long rest restores all hit dice");
    const chosen=selected(true);
    if(chosen.reduce((n,x)=>n+x.count,0)!==limit)throw new DomainError(400,"Select the full recoverable hit dice count");
    for(const {pool,count} of chosen)pool.used-=count;
   }else{
    // Legacy callers need no new fields; recover largest dice first.
    let remaining=limit;for(const pool of [...pools].sort((a,b)=>b.sides-a.sides)){const count=Math.min(remaining,pool.used);pool.used-=count;remaining-=count}
   }
   a.hp=a.maxHp;v.temporaryHp=0;resetDeath(v);v.exhaustion=Math.max(0,v.exhaustion-1);
   for(const s of v.slots)s.used=0;
  }else{
   const chosen=selected(false);
   // Validate every requested pool before any RNG draw or resource mutation.
   const results=chosen.map(({pool,count})=>({pool,count,values:Array.from({length:count},()=>{const die=random(pool.sides);if(!Number.isInteger(die)||die<1||die>pool.sides)throw Error("Invalid hit die RNG result");return die})}));
   let healed=0;
   for(const {pool,count,values} of results){
    const amount=values.reduce((sum,n)=>sum+Math.max(0,n+con(a)),0);healed+=amount;pool.used+=count;
    record("Hit dice",pool.sides,values,con(a)*count,amount);
   }
   a.hp=Math.min(a.maxHp,a.hp+healed);
  }
  if(v.hitDicePools)v.hitDice=summarizeHitDice(pools);
  for(const r of v.resources)if(r.reset==="short"||(c.rest==="long"&&r.reset==="long"))r.used=0;
  break;
 }
 case "character.deathSave":{
  if(a.hp!==0||v.stable)throw new DomainError(409,"Death save not applicable");
  const die=random(20);record("Death save",20,[die],0,die);
  if(die===20){a.hp=1;resetDeath(v)}
  else if(die>=10){v.deathSuccesses++;if(v.deathSuccesses>=3){resetDeath(v);v.stable=true}}
  else{v.deathFailures=Math.min(3,v.deathFailures+(die===1?2:1));if(v.deathFailures>=3)v.dead=true}
  break;
 }
 case "character.spend":{
  const resource=c.resource;
  const r=resource.kind==="slot"?v.slots.find(s=>s.level===resource.level):v.resources.find(r=>r.key===resource.key);
  if(!r||r.used+c.amount>r.max)throw new DomainError(409,"Resource unavailable");
  r.used+=c.amount;break;
 }
 case "character.concentration":
  if(c.spell&&(a.hp===0||v.dead||effectiveConditions(a).some(x=>["incapacitated","paralyzed","petrified","stunned","unconscious"].includes(x))))throw new DomainError(409,"Cannot concentrate");
  v.concentrating=c.spell;break;
 case "character.concentrationSave":{
  if(!v.concentrating)throw new DomainError(409,"No concentration");
  const dc=Math.max(10,Math.floor(c.damage/2)),threshold=a.ruleset==="dnd5e-2024"?Math.min(30,dc):dc;
  const die=random(20),modifier=con(a)+(a.savingThrows.includes("con")?2+Math.floor((a.level-1)/4):0);
  record("Concentration DC "+threshold,20,[die],modifier,die+modifier);
  if(die+modifier<threshold)v.concentrating="";break;
 }
 }
 a.revision++;return a.id;
}

/** GM-adjudicated attack against a saved actor. Range, cover and advantage
 * are explicitly adjudicated; no secret target information is sent to players. */
export function resolveAttack(attacker:Character,target:Character,p:Principal,c:Extract<Command,{type:"character.attack"}>,rolls:Roll[],random:Rng=rng){
 if(p.role!=="gm")throw new DomainError(403,"GM only");
 if(attacker.id===target.id)throw new DomainError(400,"Choose another target");
 if(attacker.revision!==c.revision||target.revision!==c.targetRevision)throw new DomainError(409,"Stale character revision");
 if(attacker.hp===0||attacker.vitals?.dead||effectiveConditions(attacker).some(x=>["incapacitated","paralyzed","petrified","stunned","unconscious"].includes(x)))throw new DomainError(409,"Attacker cannot act");
 if(target.vitals?.dead)throw new DomainError(409,"Target is dead");
 const profile=attacker.attacks?.find(a=>a.key===c.attackKey);
 if(!profile)throw new DomainError(404,"Attack profile unavailable");
 const ability=Math.floor((attacker.abilities[profile.ability]-10)/2),prof=profile.proficient?2+Math.floor((attacker.level-1)/4):0;
 const modifier=ability+prof+profile.attackBonus;
 const values=Array.from({length:c.mode==="normal"?1:2},()=>random(20));
 const die=c.mode==="advantage"?Math.max(...values):c.mode==="disadvantage"?Math.min(...values):values[0]!;
 const critical=die===20,hit=critical||(die!==1&&die+modifier>=target.armorClass+c.cover);
 const rollId=randomUUID();
 const label=attacker.name+": "+profile.name+" → "+target.name;
 rolls.push({id:rollId,by:p.id,sides:20,values,modifier,total:die+modifier,private:true,at:new Date().toISOString(),mode:c.mode,label:label+(critical?" · critical":hit?" · hit":" · miss")});
 if(hit){
  const count=profile.damageCount*(critical?2:1),damageValues=Array.from({length:count},()=>random(profile.damageSides));
  const bonus=profile.damageBonus+(profile.addAbilityToDamage?ability:0);
  const total=Math.max(0,damageValues.reduce((sum,n)=>sum+n,0)+bonus);
  rolls.push({id:randomUUID(),by:p.id,sides:profile.damageSides,values:damageValues,modifier:bonus,total,private:true,at:new Date().toISOString(),label:label+" · "+profile.damageType});
  applyCharacterRule(target,p,{type:"character.damage",id:c.id,actorId:target.id,revision:c.targetRevision,amount:total,damageType:profile.damageType,critical},rolls,random);
 }
 // Invalidate repeated attack intents on the same actor revision.
 attacker.revision++;
 return rollId;
}
