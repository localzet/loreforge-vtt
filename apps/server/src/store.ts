import { DatabaseSync } from "node:sqlite";
import { randomInt,randomUUID,createHash } from "node:crypto";
import { commandSchema, entityInput } from "@loreforge/contracts";
import type { Principal, Snapshot, Receipt, EntityInput } from "@loreforge/contracts";

export class DomainError extends Error {
 constructor(public readonly status:number,message:string){super(message)}
}
const assertGM=(p:Principal)=>{if(p.role!=="gm") throw new DomainError(403,"GM only")};
const empty=():Snapshot=>({sequence:0,tokens:[],characters:[],tiles:[],rolls:[],entities:[],relations:[],drafts:[]});
export class Store {
 private db:DatabaseSync;
 constructor(path:string){
  this.db=new DatabaseSync(path);
  this.db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL); CREATE TABLE IF NOT EXISTS receipts (principal TEXT NOT NULL, id TEXT NOT NULL, hash TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(principal,id)); CREATE TABLE IF NOT EXISTS audit (sequence INTEGER PRIMARY KEY, principal TEXT NOT NULL, action TEXT NOT NULL, at TEXT NOT NULL);");
  this.db.prepare("INSERT OR IGNORE INTO state VALUES(1,?)").run(JSON.stringify(empty()));
 }
 close(){this.db.close()}
 private read():Snapshot {const state=JSON.parse(this.db.prepare("SELECT body FROM state WHERE id=1").get()!.body as string) as Snapshot;return {...state,characters:state.characters??[]}}
 snapshot(p:Principal):Snapshot {
  const s=this.read();
  if(p.role==="gm")return s;
  const entities=s.entities.filter(e=>e.visibility==="public");
  const visible=new Set(entities.map(e=>e.id));
  const characters=p.role==="player"?s.characters.filter(c=>c.owner===p.id):[];
  const ownActors=new Set(characters.map(c=>c.id));
  const tokens=s.tokens.filter(t=>!t.hidden).map(t=>{const {actorId,...safe}=t;return actorId&&ownActors.has(actorId)?{...safe,actorId}:safe});
  return {...s,characters,tokens,rolls:s.rolls.filter(r=>!r.private||r.by===p.id),entities,relations:s.relations.filter(r=>r.visibility==="public"&&visible.has(r.from)&&visible.has(r.to)),drafts:[]};
 }
 private save(s:Snapshot,principal:string,action:string){
  s.sequence++;
  this.db.prepare("UPDATE state SET body=? WHERE id=1").run(JSON.stringify(s));
  this.db.prepare("INSERT INTO audit VALUES(?,?,?,?)").run(s.sequence,principal,action,new Date().toISOString());
 }
 createDraft(input:EntityInput){
  const entity=entityInput.parse(input);
  this.db.exec("BEGIN IMMEDIATE");
  try{
   const s=this.read();
   if(s.drafts.length>=100)throw new DomainError(409,"Draft limit reached");
   const draft={id:randomUUID(),entity,createdAt:new Date().toISOString()};
   s.drafts.push(draft);this.save(s,"mcp","draft.create");this.db.exec("COMMIT");return draft;
  }catch(e){this.db.exec("ROLLBACK");throw e}
 }
 command(p:Principal,raw:unknown):Receipt {
  const c=commandSchema.parse(raw);
  if(p.role==="display")throw new DomainError(403,"Display is read only");
  const hash=createHash("sha256").update(JSON.stringify(c)).digest("hex");
  this.db.exec("BEGIN IMMEDIATE");
  try {
   const previous=this.db.prepare("SELECT hash,body FROM receipts WHERE principal=? AND id=?").get(p.id,c.id);
   if(previous){
    if(previous.hash!==hash)throw new DomainError(409,"Command ID reused");
    this.db.exec("COMMIT");return JSON.parse(previous.body as string) as Receipt;
   }
   const s=this.read();let resourceId:string|undefined;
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
   this.save(s,p.id,c.type);const receipt:Receipt={ok:true,sequence:s.sequence,...(resourceId?{resourceId}:{})};
   this.db.prepare("INSERT INTO receipts VALUES(?,?,?,?)").run(p.id,c.id,hash,JSON.stringify(receipt));
   this.db.exec("COMMIT");return receipt;
  }catch(e){this.db.exec("ROLLBACK");throw e}
 }
}
