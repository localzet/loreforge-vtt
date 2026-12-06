import {z} from "zod";
import {resolve} from "node:path";
import {DomainError} from "./domain.js";
import {Store} from "./store.js";
import type {AccountDirectory,Membership} from "./accounts.js";
import type {McpScope} from "./players.js";
import {PlayerDirectory} from "./players.js";
import {AssetStore} from "./assets.js";
import {matches,validateSecrets} from "./auth.js";
import type {Secrets} from "./auth.js";
import type {Storage} from "./domain.js";
import type {Principal} from "@loreforge/contracts";
const identifier=z.string().regex(/^[a-z][a-z0-9_]{0,31}$/);
const token=z.string().min(32).max(1024);
const configured=z.object({id:identifier.refine(v=>v!=="main"),name:z.string().trim().min(1).max(120),secrets:z.object({gm:token,player:token,display:token,mcp:token,players:z.record(z.string(),token).optional()}).strict()}).strict();
export type CampaignConfig=z.infer<typeof configured>;
export function parseCampaigns(raw:string|undefined):CampaignConfig[]{
 if(!raw)return [];
 const parsed=z.array(configured).max(20).safeParse(JSON.parse(raw));
 if(!parsed.success)throw Error("Invalid VTT_CAMPAIGNS_JSON");
 return parsed.data;
}
export type CampaignOptions={id:string;name:string;dbPath:string;secrets:Secrets;storage?:Storage;assetRoot?:string;playerDirectoryPath?:string};
type Context={id:string;name:string;secrets:Secrets;store:Storage;assets:AssetStore|null;directory:PlayerDirectory};
function validate(options:CampaignOptions[]){
 const ids=new Set<string>(),tokens=new Set<string>(),paths=new Set<string>(),stores=new Set<Storage>();
 for(const o of options){
  if(!identifier.safeParse(o.id).success||ids.has(o.id)||!o.name.trim()||o.name.length>120)throw Error("Invalid or duplicate campaign");
  ids.add(o.id);validateSecrets(o.secrets);
  for(const t of [o.secrets.gm,o.secrets.player,o.secrets.display,o.secrets.mcp,...Object.values(o.secrets.players??{})]){
   if(tokens.has(t))throw Error("Campaign access secrets must be globally distinct");tokens.add(t);
  }
  for(const p of [o.dbPath,o.assetRoot,o.playerDirectoryPath]){
   if(!p||p===":memory:")continue;const path=resolve(p);
   if(paths.has(path))throw Error("Campaign data paths must be distinct");paths.add(path);
  }
  if(o.storage){if(stores.has(o.storage))throw Error("Campaign stores must be distinct");stores.add(o.storage)}
 }
}
export class CampaignDirectory{
 readonly all:Context[];
 private options:CampaignOptions[];
 constructor(options:CampaignOptions[],private accounts?:AccountDirectory){
  validate(options);this.options=[...options];
  this.all=options.map(o=>this.context(o));
 }
 private context(o:CampaignOptions):Context{return {id:o.id,name:o.name,secrets:o.secrets,store:o.storage??new Store(o.dbPath),directory:new PlayerDirectory(o.playerDirectoryPath??":memory:",o.secrets),assets:o.assetRoot?new AssetStore(o.assetRoot):null}}
 add(o:CampaignOptions){
  validate([...this.options,o]);const context=this.context(o);this.options.push(o);this.all.push(context);return context;
 }
 async removeUnregistered(id:string){const i=this.all.findIndex(c=>c.id===id);if(i<0)return;const [c]=this.all.splice(i,1);this.options=this.options.filter(o=>o.id!==id);await c!.store.close();c!.directory.close()}
 allows(m:Membership){
  const c=this.get(m.campaignId);return !!c&&(m.role==="gm"?m.principalId==="gm":c.directory.ids().includes(m.principalId));
 }
 get(id:string){return this.all.find(c=>c.id===id)}
 mcp(token:unknown):{campaign:Context;scope:McpScope}|null{
  if(typeof token!=="string"||token.length>1024||this.all.some(x=>x.directory.authenticate(token)))return null;
  let found:{campaign:Context;scope:McpScope}|null=null;
  for(const campaign of this.all){
   const scope=matches(token,campaign.secrets.mcp)?"worldbuilder":campaign.directory.authenticateMcp(token);
   if(scope){if(found)return null;found={campaign,scope}}
  }return found;
 }
 redeemInvite(code:string){
  const found=this.all.filter(c=>c.directory.hasInvite(code));
  if(found.length!==1)throw new DomainError(404,"Invitation unavailable");
  const c=found[0]!;return {...c.directory.redeemInvite(code),campaign:{id:c.id,name:c.name}};
 }
 authenticate(token:unknown):{campaign:Context;p:Principal}|null{
  if(typeof token!=="string"||token.length>1024||this.all.some(c=>matches(token,c.secrets.mcp)||c.directory.authenticateMcp(token)))return null;
  const member=this.accounts?.authenticateCampaign(token);
  if(member&&this.all.some(x=>x.directory.authenticate(token)))return null;
  if(member)return this.allows(member)?{campaign:this.get(member.campaignId)!,p:{id:member.principalId,role:member.role}}:null;
  let found:{campaign:Context;p:Principal}|null=null;
  for(const campaign of this.all){const p=campaign.directory.authenticate(token);if(p){if(found)return null;found={campaign,p}}}
  return found;
 }
 async close(){await Promise.all(this.all.map(async c=>{await c.store.close();c.directory.close()}))}
}
export type CampaignContext=Context;
