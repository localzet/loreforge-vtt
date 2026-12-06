import {DatabaseSync} from "node:sqlite";
import {createHash,randomBytes,randomUUID} from "node:crypto";
import type {Principal} from "@loreforge/contracts";
import {DomainError} from "./domain.js";
import {authenticate,playerIds} from "./auth.js";
import type {Secrets} from "./auth.js";
const hash=(token:string)=>createHash("sha256").update(token).digest("hex");
export const mcpScopes=["public-read","gm-read","worldbuilder"] as const;
export type McpScope=typeof mcpScopes[number];
type Row={id:string;enabled:number};
export class PlayerDirectory{
 private db:DatabaseSync;
 constructor(path:string,private secrets:Secrets){
  this.db=new DatabaseSync(path);
  this.db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, digest TEXT NOT NULL UNIQUE, enabled INTEGER NOT NULL CHECK(enabled IN(0,1)));");
  this.db.exec("CREATE TABLE IF NOT EXISTS mcp_keys (id TEXT PRIMARY KEY, digest TEXT NOT NULL UNIQUE, name TEXT NOT NULL, scope TEXT NOT NULL, expires INTEGER NOT NULL, enabled INTEGER NOT NULL CHECK(enabled IN(0,1))); CREATE TABLE IF NOT EXISTS invites (id TEXT PRIMARY KEY, digest TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL);");
  this.db.exec("CREATE TABLE IF NOT EXISTS display_keys(id TEXT PRIMARY KEY,digest TEXT NOT NULL UNIQUE,name TEXT NOT NULL,expires INTEGER NOT NULL);");
  const staticIds=new Set(playerIds(secrets));if((this.db.prepare("SELECT id FROM players").all() as {id:string}[]).some(r=>staticIds.has(r.id))){this.db.close();throw Error("Managed player collides with configured identity") }
 }
 authenticate(token:unknown):Principal|null{
  const staticUser=authenticate(token,this.secrets);if(staticUser)return staticUser;
  if(typeof token!=="string"||token.length<32||token.length>1024)return null;
  if(/^lfd_[0-9a-f]{64}$/.test(token)&&this.db.prepare("SELECT id FROM display_keys WHERE digest=? AND expires>?").get(hash(token),Date.now()))return {id:"display",role:"display"};
  const row=this.db.prepare("SELECT id FROM players WHERE digest=? AND enabled=1").get(hash(token));
  return row?{id:String(row.id),role:"player"}:null;
 }
 list(){
  return [...playerIds(this.secrets).map(id=>({id,enabled:true,source:"env" as const})),...(this.db.prepare("SELECT id,enabled FROM players ORDER BY id").all() as Row[]).map(r=>({id:r.id,enabled:r.enabled===1,source:"managed" as const}))];
 }
 ids(){return this.list().filter(p=>p.enabled).map(p=>p.id)}
 issue(name:string){
  if(!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(name))throw new DomainError(400,"Invalid player name");
  const id="player:"+name;
  this.db.prepare("DELETE FROM invites WHERE expires<=?").run(Date.now());
  if(this.list().some(p=>p.id===id)||this.db.prepare("SELECT id FROM invites WHERE id=?").get(id))throw new DomainError(409,"Player identity exists");
  if(this.list().length>=100)throw new DomainError(409,"Player limit");
  const token=randomBytes(32).toString("hex");
  this.db.prepare("INSERT INTO players VALUES(?,?,1)").run(id,hash(token));
  return {id,token};
 }
 rotate(id:string){
  const token=randomBytes(32).toString("hex");
  const result=this.db.prepare("UPDATE players SET digest=?,enabled=1 WHERE id=?").run(hash(token),id);
  if(!result.changes)throw new DomainError(404,"Managed player not found");
  return {id,token};
 }
 revoke(id:string){
  const result=this.db.prepare("UPDATE players SET enabled=0 WHERE id=?").run(id);
  if(!result.changes)throw new DomainError(404,"Managed player not found");
 }
 listDisplays(){this.db.prepare("DELETE FROM display_keys WHERE expires<=?").run(Date.now());return this.db.prepare("SELECT id,name,expires FROM display_keys ORDER BY name,id").all().map(r=>({id:String(r.id),name:String(r.name),expires:Number(r.expires)}))}
 issueDisplay(name:string,days:number){
  if(!name.trim()||name.length>80||!Number.isInteger(days)||days<1||days>365)throw new DomainError(400,"Invalid display key");
  if(this.listDisplays().length>=20)throw new DomainError(409,"Display key limit");
  const id=randomUUID(),token="lfd_"+randomBytes(32).toString("hex"),expires=Date.now()+days*86400000;
  this.db.prepare("INSERT INTO display_keys VALUES(?,?,?,?)").run(id,hash(token),name.trim(),expires);return {id,token,expires};
 }
 revokeDisplay(id:string){if(!this.db.prepare("DELETE FROM display_keys WHERE id=?").run(id).changes)throw new DomainError(404,"Display key not found")}
 listMcp(){return this.db.prepare("SELECT id,name,scope,expires,enabled FROM mcp_keys ORDER BY name,id").all().map(r=>({id:String(r.id),name:String(r.name),scope:String(r.scope),expires:Number(r.expires),enabled:r.enabled===1}))}
 issueMcp(name:string,scope:McpScope,days:number){
  if(!name.trim()||name.length>80||!mcpScopes.includes(scope)||!Number.isInteger(days)||days<1||days>365)throw new DomainError(400,"Invalid MCP key");
  if(this.listMcp().length>=100)throw new DomainError(409,"MCP key limit; remove old keys");
  const id=randomUUID(),token="lfm_"+randomBytes(32).toString("hex"),expires=Date.now()+days*86400000;
  this.db.prepare("INSERT INTO mcp_keys VALUES(?,?,?,?,?,1)").run(id,hash(token),name.trim(),scope,expires);
  return {id,token,scope,expires};
 }
 authenticateMcp(token:unknown):McpScope|null{
  if(typeof token!=="string"||!/^lfm_[0-9a-f]{64}$/.test(token))return null;
  const r=this.db.prepare("SELECT scope FROM mcp_keys WHERE digest=? AND enabled=1 AND expires>?").get(hash(token),Date.now());
  return r&&mcpScopes.includes(r.scope as McpScope)?r.scope as McpScope:null;
 }
 revokeMcp(id:string){if(!this.db.prepare("DELETE FROM mcp_keys WHERE id=?").run(id).changes)throw new DomainError(404,"MCP key not found")}
 listInvites(){
  this.db.prepare("DELETE FROM invites WHERE expires<=?").run(Date.now());
  return this.db.prepare("SELECT id,expires FROM invites ORDER BY id").all().map(r=>({id:String(r.id),expires:Number(r.expires)}));
 }
 issueInvite(name:string,hours:number){
  if(!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(name)||!Number.isInteger(hours)||hours<1||hours>168)throw new DomainError(400,"Invalid invitation");
  const id="player:"+name,pending=this.listInvites();
  if(this.list().some(p=>p.id===id)||pending.some(p=>p.id===id))throw new DomainError(409,"Player identity exists or reserved");
  if(this.list().length+pending.length>=100)throw new DomainError(409,"Player limit");
  const code="lfi_"+randomBytes(32).toString("hex"),expires=Date.now()+hours*3600000;
  this.db.prepare("INSERT INTO invites VALUES(?,?,?)").run(id,hash(code),expires);
  return {id,code,expires};
 }
 hasInvite(code:unknown){
  return typeof code==="string"&&/^lfi_[0-9a-f]{64}$/.test(code)&&!!this.db.prepare("SELECT id FROM invites WHERE digest=? AND expires>?").get(hash(code),Date.now());
 }
 redeemInvite(code:string){
  this.db.exec("BEGIN IMMEDIATE");
  try{
   const r=this.db.prepare("SELECT id FROM invites WHERE digest=? AND expires>?").get(hash(code),Date.now());
   if(!r)throw new DomainError(404,"Invitation unavailable");
   const id=String(r.id),token=randomBytes(32).toString("hex");
   if(this.list().some(p=>p.id===id)||this.list().length>=100)throw new DomainError(409,"Player unavailable");
   this.db.prepare("INSERT INTO players VALUES(?,?,1)").run(id,hash(token));
   this.db.prepare("DELETE FROM invites WHERE id=?").run(id);this.db.exec("COMMIT");return {id,token};
  }catch(e){this.db.exec("ROLLBACK");throw e}
 }
 revokeInvite(id:string){if(!this.db.prepare("DELETE FROM invites WHERE id=?").run(id).changes)throw new DomainError(404,"Invitation unavailable")}
 close(){this.db.close()}
}
