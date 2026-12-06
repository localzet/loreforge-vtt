import {randomInt,randomUUID} from "node:crypto";
import {defaultVitals,parseDiceFormula,evaluateDiceFormula,effectiveConditions} from "@loreforge/contracts";
import type {Character,Command,Principal,Roll,RuleInput,RuleDefinition} from "@loreforge/contracts";
import {DomainError} from "./domain.js";
import {applyCharacterRule} from "./character-rules.js";
type Rng=(sides:number)=>number;
const rng:Rng=sides=>randomInt(1,sides+1);
const mod=(n:number)=>Math.floor((n-10)/2),prof=(n:number)=>2+Math.floor((n-1)/4);
const incap=["incapacitated","paralyzed","petrified","stunned","unconscious"];
export function validateRule(rule:RuleInput){
 for(const e of rule.effects){
  if(e.kind==="damage"||e.kind==="heal"){try{parseDiceFormula(e.formula)}catch(err){throw new DomainError(400,"Invalid formula: "+(err as Error).message)}}
  if(e.kind==="condition"&&e.operation==="remove"&&e.durationRounds!==undefined)throw new DomainError(400,"Only added conditions can have a duration");
  if(!rule.save&&e.kind!=="damage"&&e.when!=="always")throw new DomainError(400,"Conditional effect requires a saving throw");
 }
}
export function executeRule(rule:RuleDefinition,characters:Character[],p:Principal,c:Extract<Command,{type:"rule.execute"}>,rolls:Roll[],random:Rng=rng,combatId?:string){
 if(p.role!=="gm")throw new DomainError(403,"GM only");
 if(rule.revision!==c.ruleRevision)throw new DomainError(409,"Stale rule revision");
 validateRule(rule);
 if(rule.effects.some(e=>e.kind==="condition"&&e.durationRounds!==undefined)&&!combatId)throw new DomainError(409,"Timed conditions require active combat");
 const source=characters.find(a=>a.id===c.actorId);
 if(!source||source.revision!==c.revision)throw new DomainError(409,"Source unavailable or changed");
 if(source.ruleset!==rule.edition||source.hp===0||source.vitals?.dead||effectiveConditions(source).some(x=>incap.includes(x)))throw new DomainError(409,"Source cannot use this rule");
 if(new Set(c.targets.map(t=>t.actorId)).size!==c.targets.length)throw new DomainError(400,"Duplicate targets");
 const targets=c.targets.map(t=>{
  const actor=characters.find(a=>a.id===t.actorId);
  if(!actor||actor.revision!==t.revision||actor.ruleset!==rule.edition||actor.vitals?.dead)throw new DomainError(409,"Target unavailable, dead, wrong edition or changed");
  return {actor,mode:t.mode,saved:false};
 });
 const record=(r:Omit<Roll,"id"|"by"|"private"|"at">)=>{const id=randomUUID();rolls.push({...r,id,by:p.id,private:true,at:new Date().toISOString()});return id};
 if(rule.cost)applyCharacterRule(source,p,{type:"character.spend",id:c.id,actorId:source.id,revision:source.revision,...rule.cost},rolls,random);
 if(rule.concentration)applyCharacterRule(source,p,{type:"character.concentration",id:c.id,actorId:source.id,revision:source.revision,spell:rule.name},rolls,random);
 const save=rule.save;
 if(save){
  const dc=save.dc.kind==="fixed"?save.dc.value:8+prof(source.level)+mod(source.abilities[save.dc.ability]);
  for(const t of targets){
   const a=t.actor,values=Array.from({length:t.mode==="normal"?1:2},()=>random(20)),die=t.mode==="advantage"?Math.max(...values):t.mode==="disadvantage"?Math.min(...values):values[0]!;
   const modifier=mod(a.abilities[save.ability])+(a.savingThrows.includes(save.ability)?prof(a.level):0),total=die+modifier;
   t.saved=total>=dc;record({sides:20,values,modifier,total,mode:t.mode,label:rule.name+": "+a.name+" save DC "+dc+(t.saved?" success":" failure")});
  }
 }
 for(const e of rule.effects){
  if(e.kind==="damage"||e.kind==="heal"){
   const outcome=evaluateDiceFormula(parseDiceFormula(e.formula),random),first=outcome.groups[0]!;
   const amount=Math.max(0,Math.min(10000,outcome.total));
   record({...outcome,sides:first.sides,values:first.values,label:rule.name+" · "+e.kind});
   for(const t of targets){
    const a=t.actor;if(a.vitals?.dead)continue;
    if(e.kind==="damage"){
     const applied=t.saved?e.onSave==="none"?0:e.onSave==="half"?Math.floor(amount/2):amount:amount;
     if(applied)applyCharacterRule(a,p,{type:"character.damage",id:c.id,actorId:a.id,revision:a.revision,amount:applied,damageType:e.damageType,critical:false},rolls,random);
    }else if(e.when==="always"||(e.when==="success")===t.saved){
     a.hp=Math.min(a.maxHp,a.hp+amount);if(a.hp>0&&a.vitals){a.vitals.stable=false;a.vitals.deathFailures=0;a.vitals.deathSuccesses=0}
     a.revision++;
    }
   }
  }else for(const t of targets){
   const a=t.actor;if(a.vitals?.dead||!(e.when==="always"||(e.when==="success")===t.saved))continue;
   const v=a.vitals??(a.vitals=defaultVitals());
   if(e.operation==="remove"){
    v.conditions=v.conditions.filter(x=>x!==e.condition);
    a.timedConditions=(a.timedConditions??[]).filter(x=>x.condition!==e.condition);
   }else if(e.durationRounds!==undefined&&combatId){
    const timed=a.timedConditions??(a.timedConditions=[]);
    const previous=timed.find(x=>x.condition===e.condition&&x.combatId===combatId);
    if(previous)previous.remainingRounds=Math.max(previous.remainingRounds,e.durationRounds);
    else timed.push({condition:e.condition,combatId,remainingRounds:e.durationRounds});
   }else v.conditions=[...new Set([...v.conditions,e.condition])];
   if(effectiveConditions(a).some(x=>incap.includes(x)))v.concentrating="";
   a.revision++;
  }
 }
 source.revision++;
 return rule.id;
}
