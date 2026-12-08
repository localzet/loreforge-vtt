export type AssetUrlView={access:string;urls:Record<string,string>};
type Load=(id:string,access:string,signal:AbortSignal)=>Promise<Blob>;
type Pending={controller:AbortController};
export class AssetUrlPool{
 private access="";
 private wanted=new Set<string>();
 private urls=new Map<string,string>();
 private active=new Map<string,Pending>();
 private failed=new Set<string>();
 private disposed=false;
 constructor(private load:Load,private makeUrl:(blob:Blob)=>string,private revokeUrl:(url:string)=>void,private publish:(view:AssetUrlView)=>void){}
 private emit(){if(!this.disposed)this.publish({access:this.access,urls:Object.fromEntries(this.urls)})}
 private clear(){
  for(const p of this.active.values())p.controller.abort();
  this.active.clear();for(const url of this.urls.values())this.revokeUrl(url);
  this.urls.clear();this.failed.clear();this.wanted.clear();
 }
 /** Keep only assets in the latest projected view. Never reuse across credentials. */
 reconcile(ids:readonly string[],access:string){
  if(this.disposed)return;
  if(access!==this.access){this.clear();this.access=access}
  this.wanted=new Set(access?ids:[]);
  for(const [id,p] of this.active)if(!this.wanted.has(id)){p.controller.abort();this.active.delete(id)}
  for(const [id,url] of this.urls)if(!this.wanted.has(id)){this.revokeUrl(url);this.urls.delete(id)}
  // A subsequent change of projected IDs is allowed to retry failed requests.
  this.failed.clear();
  this.emit();this.pump();
 }
 private pump(){
  if(this.disposed||!this.access)return;
  for(const id of this.wanted){
   if(this.active.size>=4)break;
   if(this.active.has(id)||this.urls.has(id)||this.failed.has(id))continue;
   const pending:Pending={controller:new AbortController()},access=this.access;
   this.active.set(id,pending);
   void this.run(id,access,pending);
  }
 }
 private current(id:string,access:string,p:Pending){
  return !this.disposed&&this.access===access&&this.wanted.has(id)&&this.active.get(id)===p&&!p.controller.signal.aborted;
 }
 private async run(id:string,access:string,p:Pending){
  try{
   const blob=await this.load(id,access,p.controller.signal);
   if(this.current(id,access,p)){this.urls.set(id,this.makeUrl(blob));this.emit()}
  }catch{if(this.current(id,access,p))this.failed.add(id)}
  finally{if(this.active.get(id)===p){this.active.delete(id);this.pump()}}
 }
 dispose(){if(this.disposed)return;this.disposed=true;this.clear()}
}
