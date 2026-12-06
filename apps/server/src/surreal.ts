import {randomUUID} from "node:crypto";
import {commandSchema,entityInput} from "@loreforge/contracts";
import type {Principal,Snapshot,Receipt,EntityInput,Draft,DraftBundleInput,DraftTarget,PreparationAction} from "@loreforge/contracts";
import {DomainError,empty,project,applyCommand,commandHash,neighborhood,normalizeState,addBundle,addDraft,addPreparation} from "./domain.js";
import type {Storage,RoomState} from "./domain.js";

type Config={url:string;username:string;password:string;namespace?:string;database?:string};
type Statement={status:string;result:unknown};
type StateRecord={sequence:number;body:string};
type ReceiptRecord={hash:string;body:string};
/** HTTP RPC adapter. One aggregate is retained for preview; native graph records
 * and edge mutations commit in the same DB transaction as state and receipts. */
export class SurrealStore implements Storage{
 private tail:Promise<unknown>=Promise.resolve();
 private constructor(private cfg:Config){}
 static async open(cfg:Config){
  if(!cfg.username||!cfg.password)throw Error("SurrealDB credentials required");
  const namespace=cfg.namespace??"loreforge",database=cfg.database??"loreforge";
  if(!/^[a-z][a-z0-9_]{0,63}$/.test(namespace)||!/^[a-z][a-z0-9_]{0,63}$/.test(database))throw Error("Invalid database identifier");
  const s=new SurrealStore({...cfg,namespace,database});
  await s.query("DEFINE NAMESPACE IF NOT EXISTS "+namespace+"; DEFINE DATABASE IF NOT EXISTS "+database+"; DEFINE TABLE IF NOT EXISTS room SCHEMALESS; DEFINE TABLE IF NOT EXISTS receipt SCHEMALESS; DEFINE TABLE IF NOT EXISTS audit SCHEMALESS; DEFINE TABLE IF NOT EXISTS world_entity SCHEMALESS; DEFINE TABLE IF NOT EXISTS world_relation TYPE RELATION IN world_entity OUT world_entity ENFORCED SCHEMALESS;");
  if(!(await s.readRecord())){
   try{await s.query("CREATE room:main SET sequence=0, body=$body;",{body:JSON.stringify(empty())})}
   catch(e){if(!(await s.readRecord()))throw e}
  }
  return s;
 }
 private async query(sql:string,vars:Record<string,unknown>={}):Promise<unknown[]>{
  const body=JSON.stringify({id:randomUUID(),method:"query",params:[sql,vars]});
  if(Buffer.byteLength(body)>3*1024*1024)throw new DomainError(413,"Preview storage size limit");
  const res=await fetch(this.cfg.url.replace(/\/$/,"")+"/rpc",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json","Surreal-NS":this.cfg.namespace??"loreforge","Surreal-DB":this.cfg.database??"loreforge","Authorization":"Basic "+Buffer.from(this.cfg.username+":"+this.cfg.password).toString("base64")},body,signal:AbortSignal.timeout(10000)});
  if(!res.ok)throw Error("SurrealDB HTTP "+res.status);
  const payload=await res.json() as {result?:Statement[];error?:{message?:string}};
  if(payload.error||!Array.isArray(payload.result))throw Error("SurrealDB RPC failure: "+(payload.error?.message??"invalid result"));
  const errors=payload.result.filter(x=>x.status!=="OK");
  if(errors.length)throw Error("SurrealDB query failure: "+errors.map(x=>typeof x.result==="string"?x.result:JSON.stringify(x.result)).join("; "));
  return payload.result.map(x=>x.result);
 }
 private async readRecord():Promise<StateRecord|null>{
  const [record]=await this.query("SELECT * FROM ONLY room:main;");
  return (record??null) as StateRecord|null;
 }
 private async read():Promise<RoomState>{
  const r=await this.readRecord();if(!r)throw Error("Room missing");
  const state=normalizeState(JSON.parse(r.body));if(state.sequence!==r.sequence)throw Error("State revision mismatch");
  return state;
 }
 async exportState(p:Principal){if(p.role!=="gm")throw new DomainError(403,"GM only");return this.read()}
 async restoreState(p:Principal,state:RoomState){
  if(p.role!=="gm")throw new DomainError(403,"GM only");
  return this.serialized(async()=>{
   if((await this.read()).sequence!==0||state.sequence!==0)throw new DomainError(409,"Destination campaign must be empty");
   // IDs are passed as values, never interpolated into SurrealQL.
   const entities=state.entities.map(({id,...entity})=>({uid:id,...entity}));
   const relations=state.relations.map(r=>({uid:r.id,fromId:r.from,toId:r.to,label:r.label,visibility:r.visibility}));
   const sql="FOR $entity IN $entities { CREATE type::record('world_entity',$entity.uid) CONTENT $entity; }; FOR $edge IN $relations { LET $from=type::record('world_entity',$edge.fromId); LET $to=type::record('world_entity',$edge.toId); RELATE $from->world_relation->$to SET uid=$edge.uid,label=$edge.label,visibility=$edge.visibility; };";
   await this.commit(structuredClone(state),p.id,"campaign.import",sql,{entities,relations});
  });
 }
 async snapshot(p:Principal){return project(await this.read(),p)}
 private serialized<T>(fn:()=>Promise<T>):Promise<T>{const next=this.tail.then(fn);this.tail=next.then(()=>undefined,()=>undefined);return next}
 private async commit(s:RoomState,principal:string,action:string,extraSql="",extraVars:Record<string,unknown>={}){
  const before=s.sequence;s.sequence++;
  await this.query("BEGIN TRANSACTION; LET $previous=(SELECT VALUE sequence FROM ONLY room:main); IF $previous != $expected { THROW 'stale revision'; }; UPDATE room:main SET sequence=$sequence,body=$body; CREATE audit SET sequence=$sequence,principal=$principal,action=$action,at=time::now(); "+extraSql+" COMMIT TRANSACTION;",
   {expected:before,sequence:s.sequence,body:JSON.stringify(s),principal,action,...extraVars});
 }
 private async receipt(p:Principal,id:string):Promise<ReceiptRecord|null>{
  const [r]=await this.query("SELECT * FROM ONLY type::record('receipt',$key);",{key:p.id+"_"+id});return (r??null) as ReceiptRecord|null;
 }
 async command(p:Principal,raw:unknown):Promise<Receipt>{
  const c=commandSchema.parse(raw);if(p.role==="display")throw new DomainError(403,"Display is read only");
  const hash=commandHash(c);
  return this.serialized(async()=>{
   for(let attempt=0;attempt<3;attempt++){
    const old=await this.receipt(p,c.id);
    if(old){if(old.hash!==hash)throw new DomainError(409,"Command ID reused");return JSON.parse(old.body) as Receipt}
    const s=await this.read();const before=s.sequence;const oldEntities=new Set(s.entities.map(e=>e.id)),oldRelations=new Set(s.relations.map(r=>r.id));const resourceId=applyCommand(s,p,c);
    const result:Receipt={ok:true,sequence:before+1,...(resourceId?{resourceId}:{})};
    let sql="CREATE type::record('receipt',$key) SET hash=$hash,body=$receipt;";
    const vars:Record<string,unknown>={key:p.id+"_"+c.id,hash,receipt:JSON.stringify(result)};
    if(c.type==="world.create"||(c.type==="draft.approve"&&!oldEntities.has(resourceId!))){
     const e=s.entities.find(x=>x.id===resourceId)!;const {id,...entity}=e;
     sql+=" CREATE type::record('world_entity',$entityId) CONTENT $entity;";
     Object.assign(vars,{entityId:id,entity:{uid:id,...entity}});
    }else if(c.type==="world.update"||c.type==="draft.approve"){
     const e=s.entities.find(x=>x.id===resourceId)!;const {id,...entity}=e;
     sql+=" UPDATE type::record('world_entity',$entityId) CONTENT $entity;";
     Object.assign(vars,{entityId:id,entity:{uid:id,...entity}});
    }else if(c.type==="world.unlink"){
     sql+=" DELETE world_relation WHERE uid=$edgeId;";vars.edgeId=c.relationId;
    }else if(c.type==="world.link"){
     const r=s.relations.find(x=>x.id===resourceId)!;
     sql+=" LET $from=type::record('world_entity',$fromId); LET $to=type::record('world_entity',$toId); RELATE $from->world_relation->$to SET uid=$edgeId,label=$label,visibility=$visibility;";
     Object.assign(vars,{fromId:r.from,toId:r.to,edgeId:r.id,label:r.label,visibility:r.visibility});
    }
    if(c.type==="bundle.approve"){
     let i=0;
     for(const e of s.entities.filter(e=>!oldEntities.has(e.id))){
      const {id,...entity}=e;const k=i++;sql+=" CREATE type::record('world_entity',$bundleId"+k+") CONTENT $bundleEntity"+k+";";
      vars["bundleId"+k]=id;vars["bundleEntity"+k]={uid:id,...entity};
     }
     i=0;
     for(const r of s.relations.filter(r=>!oldRelations.has(r.id))){
      const k=i++;
      sql+=" LET $bf"+k+"=type::record('world_entity',$bfrom"+k+"); LET $bt"+k+"=type::record('world_entity',$bto"+k+"); RELATE $bf"+k+"->world_relation->$bt"+k+" SET uid=$buid"+k+",label=$blabel"+k+",visibility=$bvis"+k+";";
      vars["bfrom"+k]=r.from;vars["bto"+k]=r.to;vars["buid"+k]=r.id;vars["blabel"+k]=r.label;vars["bvis"+k]=r.visibility;
     }
    }
    try{await this.commit(s,p.id,c.type,sql,vars);return result}
    catch(e){
     const latest=await this.readRecord();if(latest?.sequence===before)throw e;
    }
   }
   throw new DomainError(409,"Concurrent update; retry command");
  });
 }
 async createBundle(input:DraftBundleInput){
  return this.serialized(async()=>{const s=await this.read();const b=addBundle(s,input);await this.commit(s,"mcp","bundle.create");return b});
 }
 async createPreparation(title:string,input:PreparationAction){
  return this.serialized(async()=>{const state=await this.read();const draft=addPreparation(state,title,input);await this.commit(state,"mcp","preparation.create");return draft});
 }
 async createDraft(input:EntityInput,target?:DraftTarget):Promise<Draft>{
  return this.serialized(async()=>{const state=await this.read();const draft=addDraft(state,input,target);await this.commit(state,"mcp",target?"draft.update":"draft.create");return draft});
 }
 async neighbors(p:Principal,uid:string){
  const s=await this.read();
  neighborhood(s,p,uid); // authorization before native graph traversal
  const values=await this.query("LET $node=type::record('world_entity',$uid); SELECT VALUE ->world_relation->world_entity.uid FROM ONLY $node;",{uid});
  const result=values.at(-1);
  const ids=new Set((Array.isArray(result)?result.flat(Infinity):[result]).filter((v):v is string=>typeof v==="string"));
  return neighborhood(s,p,uid,ids);
 }
 async close(){await this.tail}
}
