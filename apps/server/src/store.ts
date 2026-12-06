import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import {DomainError,empty,project,applyCommand,commandHash,neighborhood,normalizeState,addBundle,addDraft,addPreparation} from "./domain.js";
export {DomainError} from "./domain.js";
import { commandSchema, entityInput } from "@loreforge/contracts";
import type {RoomState} from "./domain.js";
import type { Principal, Snapshot, Receipt, EntityInput, DraftBundleInput,DraftTarget,PreparationAction } from "@loreforge/contracts";

export class Store {
 private db:DatabaseSync;
 constructor(path:string){
  this.db=new DatabaseSync(path);
  this.db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL); CREATE TABLE IF NOT EXISTS receipts (principal TEXT NOT NULL, id TEXT NOT NULL, hash TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(principal,id)); CREATE TABLE IF NOT EXISTS audit (sequence INTEGER PRIMARY KEY, principal TEXT NOT NULL, action TEXT NOT NULL, at TEXT NOT NULL);");
  this.db.prepare("INSERT OR IGNORE INTO state VALUES(1,?)").run(JSON.stringify(empty()));
 }
 close(){this.db.close()}
 private read(){return normalizeState(JSON.parse(this.db.prepare("SELECT body FROM state WHERE id=1").get()!.body as string))}
 exportState(p:Principal){if(p.role!=="gm")throw new DomainError(403,"GM only");return this.read()}
 restoreState(p:Principal,state:RoomState){
  if(p.role!=="gm")throw new DomainError(403,"GM only");
  this.db.exec("BEGIN IMMEDIATE");
  try{
   if(this.read().sequence!==0||state.sequence!==0)throw new DomainError(409,"Destination campaign must be empty");
   this.save(structuredClone(state),p.id,"campaign.import");this.db.exec("COMMIT");
  }catch(e){this.db.exec("ROLLBACK");throw e}
 }
 snapshot(p:Principal):Snapshot {
  const s=this.read();
  return project(s,p);
 }
 neighbors(p:Principal,uid:string){return neighborhood(this.read(),p,uid)}
 private save(s:ReturnType<typeof normalizeState>,principal:string,action:string){
  s.sequence++;
  this.db.prepare("UPDATE state SET body=? WHERE id=1").run(JSON.stringify(s));
  this.db.prepare("INSERT INTO audit VALUES(?,?,?,?)").run(s.sequence,principal,action,new Date().toISOString());
 }
 createBundle(input:DraftBundleInput){
  this.db.exec("BEGIN IMMEDIATE");
  try{const s=this.read();const b=addBundle(s,input);this.save(s,"mcp","bundle.create");this.db.exec("COMMIT");return b}
  catch(e){this.db.exec("ROLLBACK");throw e}
 }
 createPreparation(title:string,input:PreparationAction){
  this.db.exec("BEGIN IMMEDIATE");
  try{const state=this.read();const draft=addPreparation(state,title,input);this.save(state,"mcp","preparation.create");this.db.exec("COMMIT");return draft}
  catch(e){this.db.exec("ROLLBACK");throw e}
 }
 createDraft(input:EntityInput,target?:DraftTarget){
  this.db.exec("BEGIN IMMEDIATE");
  try{const state=this.read();const draft=addDraft(state,input,target);this.save(state,"mcp",target?"draft.update":"draft.create");this.db.exec("COMMIT");return draft}
  catch(e){this.db.exec("ROLLBACK");throw e}
 }
 command(p:Principal,raw:unknown):Receipt {
  const c=commandSchema.parse(raw);
  if(p.role==="display")throw new DomainError(403,"Display is read only");
  const hash=commandHash(c);
  this.db.exec("BEGIN IMMEDIATE");
  try {
   const previous=this.db.prepare("SELECT hash,body FROM receipts WHERE principal=? AND id=?").get(p.id,c.id);
   if(previous){
    if(previous.hash!==hash)throw new DomainError(409,"Command ID reused");
    this.db.exec("COMMIT");return JSON.parse(previous.body as string) as Receipt;
   }
   const s=this.read();const resourceId=applyCommand(s,p,c);
   this.save(s,p.id,c.type);const receipt:Receipt={ok:true,sequence:s.sequence,...(resourceId?{resourceId}:{})};
   this.db.prepare("INSERT INTO receipts VALUES(?,?,?,?)").run(p.id,c.id,hash,JSON.stringify(receipt));
   this.db.exec("COMMIT");return receipt;
  }catch(e){this.db.exec("ROLLBACK");throw e}
 }
}
