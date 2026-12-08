import {randomUUID} from "node:crypto";
import type {AudioPlayback} from "@loreforge/contracts";
import type {CampaignContext} from "./campaigns.js";
const gm={id:"gm",role:"gm"} as const;
/** Планировщик одного процесса; переходы повторно проверяются в транзакции хранилища. */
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
    const state=await campaign.store.exportState(gm),p=state.audioPlayback;
    const duration=(playback:AudioPlayback)=>state.audioTracks?.find(t=>t.assetId===playback.assetId)?.durationMs;
    const eligible=(playback:AudioPlayback|null|undefined):playback is AudioPlayback=>!!playback&&!playback.paused&&!playback.loop&&!!duration(playback);
    const due=(playback:AudioPlayback)=>playback.positionMs+Math.max(0,Date.now()-playback.startedAt)>=duration(playback)!;
    const playlist=eligible(p)&&p.playlist?.auto?p:undefined;
    const layers=(["ambience","effects"] as const).flatMap(channel=>{const playback=state.audioChannels?.[channel];return eligible(playback)?[{channel,playback}]:[]});
    if(!playlist&&!layers.length){if(this.watched.get(campaign)===marker)this.watched.delete(campaign);continue}
    if(playlist&&due(playlist)){
     try{await campaign.store.command(gm,{type:"media.playlist.advance",id:randomUUID(),generation:playlist.generation});this.notify(campaign)}catch{/* Состояние могло измениться параллельно. */}
    }
    for(const {channel,playback} of layers){
     if(this.closed)return;
     if(due(playback))try{await campaign.store.command(gm,{type:"media.layer.expire",id:randomUUID(),generation:playback.generation,channel});this.notify(campaign)}catch{/* Не мешаем обработке других каналов. */}
    }
   }catch{/* Повторим чтение на следующем такте. */}
  }
 }
 async close(){this.closed=true;if(this.timer)clearInterval(this.timer);await this.running;this.watched.clear()}
}
