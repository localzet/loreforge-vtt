import {randomUUID} from "node:crypto";
import type {CampaignContext} from "./campaigns.js";
const gm={id:"gm",role:"gm"} as const;
/** Single-process scheduler; all transitions are checked again inside the storage transaction. */
export class AutomaticPlaylists{
 private watched=new Map<CampaignContext,object>();
 private timer:ReturnType<typeof setInterval>|undefined;
 private running:Promise<void>|undefined;
 private closed=false;
 constructor(private notify:(campaign:CampaignContext)=>void){}
 watch(campaign:CampaignContext){if(!this.closed)this.watched.set(campaign,{})}
 start(campaigns:readonly CampaignContext[]){
  if(this.timer||this.closed)return;
  for(const campaign of campaigns)this.watch(campaign);
  this.timer=setInterval(()=>{if(!this.running&&!this.closed)this.running=this.tick().finally(()=>{this.running=undefined})},500);
  this.timer.unref();
 }
 private async tick(){
  for(const [campaign,marker] of [...this.watched]){
   if(this.closed)return;
   try{
    const state=await campaign.store.exportState(gm),p=state.audioPlayback,ref=p?.playlist;
    if(!p||!ref?.auto||p.paused){
     if(this.watched.get(campaign)===marker)this.watched.delete(campaign);
     continue;
    }
    const duration=state.audioTracks?.find(t=>t.assetId===p.assetId)?.durationMs;
    if(!duration){if(this.watched.get(campaign)===marker)this.watched.delete(campaign);continue}
    if(p.positionMs+Math.max(0,Date.now()-p.startedAt)<duration)continue;
    await campaign.store.command(gm,{type:"media.playlist.advance",id:randomUUID(),generation:p.generation});
    this.notify(campaign);
   }catch{/* Retry on next tick; a concurrent mutation may have invalidated this generation. */}
  }
 }
 async close(){this.closed=true;if(this.timer)clearInterval(this.timer);await this.running;this.watched.clear()}
}
