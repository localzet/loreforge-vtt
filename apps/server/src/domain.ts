import {randomUUID,randomInt,createHash} from "node:crypto";
import type {Principal,Snapshot,Command,Receipt,EntityInput,Draft,Entity,Relation} from "@loreforge/contracts";
export class DomainError extends Error {constructor(public readonly status:number,message:string){super(message)}}
const assertGM=(p:Principal)=>{if(p.role!=="gm")throw new DomainError(403,"GM only")};
export const empty=():Snapshot=>({sequence:0,tokens:[],characters:[],tiles:[],rolls:[],entities:[],relations:[],drafts:[]});
export const commandHash=(c:Command)=>createHash("sha256").update(JSON.stringify(c)).digest("hex");
export function project(s:Snapshot,p:Principal):Snapshot{
  if(p.role==="gm")return s;
  const entities=s.entities.filter(e=>e.visibility==="public");
  const visible=new Set(entities.map(e=>e.id));
  const characters=p.role==="player"?s.characters.filter(c=>c.owner===p.id):[];
  const ownActors=new Set(characters.map(c=>c.id));
  const tokens=s.tokens.filter(t=>!t.hidden).map(t=>{const {actorId,...safe}=t;return actorId&&ownActors.has(actorId)?{...safe,actorId}:safe});
  return {...s,characters,tokens,rolls:s.rolls.filter(r=>!r.private||r.by===p.id),entities,relations:s.relations.filter(r=>r.visibility==="public"&&visible.has(r.from)&&visible.has(r.to)),drafts:[]};
}
export function applyCommand(s:Snapshot,p:Principal,c:Command):string|undefined{
 if(p.role==="display")throw new DomainError(403,"Display is read only");
 let resourceId:string|undefined;
   switch(c.type){
    case "character.create":
     assertGM(p);if(s.characters.length>=500)throw new DomainError(409,"Character limit");
     resourceId=randomUUID();s.characters.push({...c.sheet,id:resourceId,revision:0});break;
    case "character.update":{
     const actor=s.characters.find(a=>a.id===c.actorId);
     if(!actor||(p.role!=="gm"&&(actor.owner!==p.id||c.sheet.owner!==p.id)))throw new DomainError(403,"Character unavailable");
     if(actor.revision!==c.revision)throw new DomainError(409,"Stale character revision");
     Object.assign(actor,c.sheet,{revision:actor.revision+1});resourceId=actor.id;
     for(const t of s.tokens.filter(t=>t.actorId===actor.id)){if(t.owner!==actor.owner){t.owner=actor.owner;t.revision++}}
     break;
    }
    case "token.create":
     assertGM(p);if(s.tokens.length>=500)throw new DomainError(409,"Token limit");
     if(c.token.actorId&&!s.characters.some(a=>a.id===c.token.actorId&&a.owner===c.token.owner))throw new DomainError(400,"Invalid character link");
     resourceId=randomUUID();s.tokens.push({...c.token,id:resourceId,revision:0});break;
    case "token.move":{
     const t=s.tokens.find(t=>t.id===c.tokenId);
     if(!t||(p.role!=="gm"&&(t.hidden||t.owner!==p.id)))throw new DomainError(403,"Token unavailable");
     if(t.revision!==c.revision)throw new DomainError(409,"Stale token revision");
     if(s.tiles.some(tile=>tile.x===c.x&&tile.y===c.y&&tile.terrain==="wall"))throw new DomainError(409,"Wall cell");
     Object.assign(t,{x:c.x,y:c.y,revision:t.revision+1});resourceId=t.id;break;
    }
    case "tile.paint":
     assertGM(p);s.tiles=s.tiles.filter(t=>t.x!==c.x||t.y!==c.y);
     if(c.terrain!=="empty")s.tiles.push({x:c.x,y:c.y,terrain:c.terrain});break;
    case "dice.roll":{
     const values=Array.from({length:c.count},()=>randomInt(1,c.sides+1));
     resourceId=randomUUID();s.rolls.push({id:resourceId,by:p.id,sides:c.sides,values,modifier:c.modifier,total:values.reduce((a,b)=>a+b,0)+c.modifier,private:c.private,at:new Date().toISOString()});
     s.rolls=s.rolls.slice(-200);break;
    }
    case "world.create":
     assertGM(p);if(s.entities.length>=5000)throw new DomainError(409,"Entity limit");
     resourceId=randomUUID();s.entities.push({...c.entity,id:resourceId});break;
    case "world.link":
     assertGM(p);if(s.relations.length>=10000)throw new DomainError(409,"Relation limit");
     if(!s.entities.some(e=>e.id===c.relation.from)||!s.entities.some(e=>e.id===c.relation.to))throw new DomainError(404,"Unknown endpoint");
     resourceId=randomUUID();s.relations.push({...c.relation,id:resourceId});break;
    case "draft.approve":{
     assertGM(p);const d=s.drafts.find(d=>d.id===c.draftId);
     if(!d)throw new DomainError(404,"Draft not found");
     if(s.entities.length>=5000)throw new DomainError(409,"Entity limit");
     resourceId=randomUUID();s.entities.push({...d.entity,id:resourceId});s.drafts=s.drafts.filter(d=>d.id!==c.draftId);break;
    }
    case "draft.discard":
     assertGM(p);if(!s.drafts.some(d=>d.id===c.draftId))throw new DomainError(404,"Draft not found");
     s.drafts=s.drafts.filter(d=>d.id!==c.draftId);break;
   }
 return resourceId;
}
export function neighborhood(s:Snapshot,p:Principal,uid:string,native?:Set<string>):{entities:Entity[];relations:Relation[]}{
 const view=project(s,p);const node=view.entities.find(e=>e.id===uid);
 if(!node)throw new DomainError(404,"Entity unavailable");
 const relations=view.relations.filter(r=>r.from===uid&&(!native||native.has(r.to))).slice(0,100);
 const ids=new Set([uid,...relations.map(r=>r.to)]);
 return {entities:view.entities.filter(e=>ids.has(e.id)),relations};
}
export interface Storage{
 snapshot(p:Principal):Snapshot|Promise<Snapshot>;
 command(p:Principal,raw:unknown):Receipt|Promise<Receipt>;
 createDraft(input:EntityInput):Draft|Promise<Draft>;
 neighbors(p:Principal,uid:string):ReturnType<typeof neighborhood>|Promise<ReturnType<typeof neighborhood>>;
 close():void|Promise<void>;
}
