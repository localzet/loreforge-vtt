import {DatabaseSync} from "node:sqlite";
import {createHash,randomBytes} from "node:crypto";
import type {Principal} from "@loreforge/contracts";
import {DomainError} from "./domain.js";
import {authenticate,playerIds} from "./auth.js";
import type {Secrets} from "./auth.js";
const hash=(token:string)=>createHash("sha256").update(token).digest("hex");
type Row={id:string;enabled:number};
export class PlayerDirectory{
 private db:DatabaseSync;
 constructor(path:string,private secrets:Secrets){
  this.db=new DatabaseSync(path);
  this.db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, digest TEXT NOT NULL UNIQUE, enabled INTEGER NOT NULL CHECK(enabled IN(0,1)));");
  const staticIds=new Set(playerIds(secrets));if((this.db.prepare("SELECT id FROM players").all() as {id:string}[]).some(r=>staticIds.has(r.id))){this.db.close();throw Error("Managed player collides with configured identity") }
 }
 authenticate(token:unknown):Principal|null{
  const staticUser=authenticate(token,this.secrets);if(staticUser)return staticUser;
  if(typeof token!=="string"||token.length<32||token.length>1024)return null;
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
  if(this.list().some(p=>p.id===id))throw new DomainError(409,"Player identity exists");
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
 close(){this.db.close()}
}
