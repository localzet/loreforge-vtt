import {DatabaseSync} from "node:sqlite";
import {createHash,randomBytes,randomUUID,scrypt,timingSafeEqual} from "node:crypto";
import type {Principal} from "@loreforge/contracts";
import {DomainError} from "./domain.js";
const hash=(token:string)=>createHash("sha256").update(token).digest("hex");
const sessionMs=12*3600000;
const recoveryPattern=/^lfr_[0-9a-f]{64}$/;
export type Membership={campaignId:string;principalId:string;role:"gm"|"player"};
export type AccountSession={accountId:string;username:string;digest:string};
type PasswordRow={id:string;username:string;salt:string;digest:string};
export type RegisteredCampaign={id:string;name:string};
const usernamePattern=/^[a-z0-9][a-z0-9_.-]{2,39}$/;
function validateCredentials(username:string,password:string){
 if(!usernamePattern.test(username)||password.length<12||password.length>128)throw new DomainError(400,"Username 3–40 characters and password 12–128 characters required");
}
let activeKdf=0;
async function derive(password:string,salt:string):Promise<Buffer>{
 if(activeKdf>=4)throw new DomainError(503,"Authentication busy");
 activeKdf++;
 try{return await new Promise<Buffer>((resolve,reject)=>scrypt(password,Buffer.from(salt,"hex"),32,{N:32768,r:8,p:1,maxmem:64*1024*1024},(e,b)=>e?reject(e):resolve(b)))}finally{activeKdf--}
}
export class AccountDirectory{
 private db:DatabaseSync;
 constructor(path:string){
  this.db=new DatabaseSync(path);
  this.db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, digest TEXT NOT NULL); CREATE TABLE IF NOT EXISTS memberships (account_id TEXT NOT NULL REFERENCES accounts(id), campaign_id TEXT NOT NULL, principal_id TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN('gm','player')), PRIMARY KEY(account_id,campaign_id), UNIQUE(campaign_id,principal_id)); CREATE TABLE IF NOT EXISTS account_sessions (digest TEXT PRIMARY KEY,account_id TEXT NOT NULL REFERENCES accounts(id),expires INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS campaign_sessions (digest TEXT PRIMARY KEY,parent TEXT NOT NULL REFERENCES account_sessions(digest) ON DELETE CASCADE,campaign_id TEXT NOT NULL,expires INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS managed_campaigns(id TEXT PRIMARY KEY,name TEXT NOT NULL,owner TEXT NOT NULL REFERENCES accounts(id)); CREATE TABLE IF NOT EXISTS account_recovery (digest TEXT PRIMARY KEY,account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE); CREATE INDEX IF NOT EXISTS recovery_account ON account_recovery(account_id);");
 }
 private issue(accountId:string){
  const token="lfa_"+randomBytes(32).toString("hex"),expires=Date.now()+sessionMs;
  this.db.prepare("DELETE FROM account_sessions WHERE expires<=?").run(Date.now());
  // At most ten active account sessions; reject rather than silently revoke another device.
  if(Number(this.db.prepare("SELECT COUNT(*) AS n FROM account_sessions WHERE account_id=?").get(accountId)?.n)>=10)throw new DomainError(409,"Too many account sessions; sign out on another device");
  this.db.prepare("INSERT INTO account_sessions VALUES(?,?,?)").run(hash(token),accountId,expires);
  return {token,expires};
 }
 private link(accountId:string,campaignId:string,p:Principal){
  if(p.role==="display"||p.id==="player")throw new DomainError(403,"Named player or GM required");
  if(this.db.prepare("SELECT account_id FROM memberships WHERE campaign_id=? AND principal_id=?").get(campaignId,p.id)||this.db.prepare("SELECT account_id FROM memberships WHERE campaign_id=? AND account_id=?").get(campaignId,accountId))throw new DomainError(409,"Membership already linked");
  this.db.prepare("INSERT INTO memberships VALUES(?,?,?,?)").run(accountId,campaignId,p.id,p.role);
 }
 async register(username:string,password:string,campaignId:string,p:Principal,stillAuthorized:()=>boolean){
  validateCredentials(username,password);if(p.role==="display"||p.id==="player")throw new DomainError(403,"Named player or GM required");
  const salt=randomBytes(16).toString("hex"),digest=(await derive(password,salt)).toString("hex"),id=randomUUID();
  if(!stillAuthorized())throw new DomainError(401,"Access revoked");
  this.db.exec("BEGIN IMMEDIATE");
  try{
   if(this.db.prepare("SELECT id FROM accounts WHERE username=?").get(username))throw new DomainError(409,"Username unavailable");
   this.db.prepare("INSERT INTO accounts VALUES(?,?,?,?)").run(id,username,salt,digest);this.link(id,campaignId,p);
   const session=this.issue(id);this.db.exec("COMMIT");return session;
  }catch(e){this.db.exec("ROLLBACK");throw e}
 }
 async login(username:string,password:string){
  validateCredentials(username,password);
  const r=this.db.prepare("SELECT * FROM accounts WHERE username=?").get(username) as PasswordRow|undefined;
  const actual=await derive(password,r?.salt??"0".repeat(32)),expected=Buffer.from(r?.digest??"0".repeat(64),"hex");
  if(!timingSafeEqual(actual,expected)||!r)throw new DomainError(401,"Invalid credentials");
  // A concurrent password change invalidates this login attempt.
  if(this.db.prepare("SELECT digest FROM accounts WHERE id=?").get(r.id)?.digest!==r.digest)throw new DomainError(401,"Invalid credentials");
  return this.issue(r.id);
 }
 authenticate(token:unknown):AccountSession|null{
  if(typeof token!=="string"||!/^lfa_[0-9a-f]{64}$/.test(token))return null;
  const digest=hash(token),r=this.db.prepare("SELECT a.id,a.username FROM account_sessions s JOIN accounts a ON a.id=s.account_id WHERE s.digest=? AND s.expires>?").get(digest,Date.now());
  return r?{accountId:String(r.id),username:String(r.username),digest}:null;
 }
 authenticateCampaign(token:unknown):Membership|null{
  if(typeof token!=="string"||!/^lfc_[0-9a-f]{64}$/.test(token))return null;
  const now=Date.now(),r=this.db.prepare("SELECT m.campaign_id,m.principal_id,m.role FROM campaign_sessions c JOIN account_sessions s ON s.digest=c.parent JOIN memberships m ON m.account_id=s.account_id AND m.campaign_id=c.campaign_id WHERE c.digest=? AND c.expires>? AND s.expires>?").get(hash(token),now,now);
  return r?{campaignId:String(r.campaign_id),principalId:String(r.principal_id),role:r.role as Membership["role"]}:null;
 }
 memberships(accountId:string):Membership[]{return this.db.prepare("SELECT campaign_id,principal_id,role FROM memberships WHERE account_id=? ORDER BY campaign_id").all(accountId).map(r=>({campaignId:String(r.campaign_id),principalId:String(r.principal_id),role:r.role as Membership["role"]}))}
 addMembership(session:AccountSession,campaignId:string,p:Principal){this.link(session.accountId,campaignId,p)}
 select(session:AccountSession,campaignId:string){
  const parent=this.db.prepare("SELECT expires FROM account_sessions WHERE digest=? AND expires>?").get(session.digest,Date.now());
  if(!parent||!this.memberships(session.accountId).some(m=>m.campaignId===campaignId))throw new DomainError(403,"Campaign unavailable");
  this.db.prepare("DELETE FROM campaign_sessions WHERE expires<=?").run(Date.now());
  const token="lfc_"+randomBytes(32).toString("hex"),expires=Number(parent.expires);
  // A switch replaces the previous session for this account login.
  this.db.exec("BEGIN IMMEDIATE");
  try{this.db.prepare("DELETE FROM campaign_sessions WHERE parent=?").run(session.digest);this.db.prepare("INSERT INTO campaign_sessions VALUES(?,?,?,?)").run(hash(token),session.digest,campaignId,expires);this.db.exec("COMMIT");return {token,expires}}
  catch(e){this.db.exec("ROLLBACK");throw e}
 }
 revokeMembershipSessions(campaignId:string,principalId:string){
  this.db.prepare("DELETE FROM campaign_sessions WHERE campaign_id=? AND parent IN (SELECT s.digest FROM account_sessions s JOIN memberships m ON m.account_id=s.account_id WHERE m.campaign_id=? AND m.principal_id=?)").run(campaignId,campaignId,principalId);
 }
 logout(session:AccountSession){this.db.prepare("DELETE FROM account_sessions WHERE digest=?").run(session.digest)}
 async rotateRecoveryCodes(session:AccountSession,password:string){
  validateCredentials(session.username,password);
  const row=this.db.prepare("SELECT * FROM accounts WHERE id=?").get(session.accountId) as PasswordRow|undefined;
  if(!row||!timingSafeEqual(await derive(password,row.salt),Buffer.from(row.digest,"hex")))throw new DomainError(401,"Invalid credentials");
  const codes=Array.from({length:6},()=>"lfr_"+randomBytes(32).toString("hex"));
  this.db.exec("BEGIN IMMEDIATE");
  try{
   if(!this.db.prepare("SELECT digest FROM account_sessions WHERE digest=? AND account_id=? AND expires>?").get(session.digest,session.accountId,Date.now())||this.db.prepare("SELECT digest FROM accounts WHERE id=?").get(row.id)?.digest!==row.digest)throw new DomainError(401,"Session changed");
   this.db.prepare("DELETE FROM account_recovery WHERE account_id=?").run(row.id);
   for(const code of codes)this.db.prepare("INSERT INTO account_recovery VALUES(?,?)").run(hash(code),row.id);
   this.db.exec("COMMIT");return codes;
  }catch(e){this.db.exec("ROLLBACK");throw e}
 }
 async recoverPassword(username:string,code:string,next:string){
  validateCredentials(username,next);
  if(!recoveryPattern.test(code))throw new DomainError(401,"Invalid recovery credentials");
  const key=hash(code),find=()=>this.db.prepare("SELECT a.id,a.digest FROM accounts a JOIN account_recovery r ON r.account_id=a.id WHERE a.username=? AND r.digest=?").get(username,key);
  const row=find();
  // Run bounded KDF even for a missing code to avoid a fast username oracle.
  const salt=randomBytes(16).toString("hex"),digest=(await derive(next,salt)).toString("hex");
  this.db.exec("BEGIN IMMEDIATE");
  try{
   const current=find();
   if(!row||!current||current.id!==row.id||current.digest!==row.digest)throw new DomainError(401,"Invalid recovery credentials");
   this.db.prepare("UPDATE accounts SET salt=?,digest=? WHERE id=?").run(salt,digest,String(row.id));
   this.db.prepare("DELETE FROM account_recovery WHERE account_id=?").run(String(row.id));
   this.db.prepare("DELETE FROM account_sessions WHERE account_id=?").run(String(row.id));
   this.db.exec("COMMIT");
  }catch(e){this.db.exec("ROLLBACK");throw e}
 }
 async changePassword(session:AccountSession,current:string,next:string){
  validateCredentials(session.username,next);if(current.length<12||current.length>128)throw new DomainError(401,"Invalid credentials");
  const row=this.db.prepare("SELECT * FROM accounts WHERE id=?").get(session.accountId) as PasswordRow|undefined;
  if(!row||!timingSafeEqual(await derive(current,row.salt),Buffer.from(row.digest,"hex")))throw new DomainError(401,"Invalid credentials");
  const salt=randomBytes(16).toString("hex"),digest=(await derive(next,salt)).toString("hex");
  this.db.exec("BEGIN IMMEDIATE");
  try{
   if(!this.db.prepare("SELECT digest FROM account_sessions WHERE digest=? AND expires>?").get(session.digest,Date.now())||this.db.prepare("SELECT digest FROM accounts WHERE id=?").get(row.id)?.digest!==row.digest)throw new DomainError(401,"Session changed");
   this.db.prepare("UPDATE accounts SET salt=?,digest=? WHERE id=?").run(salt,digest,row.id);this.db.prepare("DELETE FROM account_sessions WHERE account_id=?").run(row.id);this.db.prepare("DELETE FROM account_recovery WHERE account_id=?").run(row.id);
   const replacement=this.issue(row.id);this.db.exec("COMMIT");return replacement;
  }catch(e){this.db.exec("ROLLBACK");throw e}
 }
 async operatorResetPassword(username:string,next:string){
  validateCredentials(username,next);const salt=randomBytes(16).toString("hex"),digest=(await derive(next,salt)).toString("hex");
  this.db.exec("BEGIN IMMEDIATE");
  try{
   const row=this.db.prepare("SELECT id FROM accounts WHERE username=?").get(username);if(!row)throw new DomainError(404,"Account not found");
   this.db.prepare("UPDATE accounts SET salt=?,digest=? WHERE id=?").run(salt,digest,String(row.id));this.db.prepare("DELETE FROM account_sessions WHERE account_id=?").run(String(row.id));this.db.prepare("DELETE FROM account_recovery WHERE account_id=?").run(String(row.id));this.db.exec("COMMIT");
  }catch(e){this.db.exec("ROLLBACK");throw e}
 }
 registeredCampaigns():RegisteredCampaign[]{return this.db.prepare("SELECT id,name FROM managed_campaigns ORDER BY id").all().map(r=>({id:String(r.id),name:String(r.name)}))}
 ownsCampaign(accountId:string,id:string){return !!this.db.prepare("SELECT id FROM managed_campaigns WHERE id=? AND owner=?").get(id,accountId)}
 renameCampaign(session:AccountSession,id:string,rawName:string){
  const name=rawName.trim();
  if(!name||name.length>120)throw new DomainError(400,"Campaign name must contain 1–120 characters");
  this.db.exec("BEGIN IMMEDIATE");
  try{
   if(!this.db.prepare("SELECT digest FROM account_sessions WHERE digest=? AND account_id=? AND expires>?").get(session.digest,session.accountId,Date.now()))throw new DomainError(401,"Session expired");
   if(!this.ownsCampaign(session.accountId,id)||!this.memberships(session.accountId).some(m=>m.campaignId===id&&m.role==="gm"&&m.principalId==="gm"))throw new DomainError(403,"Managed campaign owner required");
   this.db.prepare("UPDATE managed_campaigns SET name=? WHERE id=? AND owner=?").run(name,id,session.accountId);
   this.db.exec("COMMIT");return name;
  }catch(e){this.db.exec("ROLLBACK");throw e}
 }
 registerCampaign(session:AccountSession,id:string,name:string){
  this.db.exec("BEGIN IMMEDIATE");
  try{
   if(!this.db.prepare("SELECT digest FROM account_sessions WHERE digest=? AND expires>?").get(session.digest,Date.now()))throw new DomainError(401,"Session expired");
   this.db.prepare("INSERT INTO managed_campaigns VALUES(?,?,?)").run(id,name,session.accountId);
   this.link(session.accountId,id,{id:"gm",role:"gm"});this.db.exec("COMMIT");
  }catch(e){this.db.exec("ROLLBACK");throw e}
 }
 close(){this.db.close()}
}
