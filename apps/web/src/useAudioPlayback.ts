import {useEffect,useRef,useState} from "react";
import type {AudioPlayback} from "@loreforge/contracts";
/** Каждый канал имеет собственный URL, часы, локальную громкость и разрешение. */
export function useAudioPlayback(playback:AudioPlayback|null|undefined,access:string){
 const assetId=playback?.assetId,generation=playback?.generation;
 const audio=useRef<HTMLAudioElement>(null),[source,setSource]=useState<{assetId:string;generation:string;access:string;url:string}|null>(null),[enabled,setEnabled]=useState(false),[volume,setVolume]=useState(.6),[error,setError]=useState("");
 // URL привязан к треку и ключу доступа: старый blob не используется при переключении.
 const src=source&&source.assetId===assetId&&source.generation===generation&&source.access===access?source.url:"";
 const current=useRef(playback);current.current=playback;
 useEffect(()=>{
  setSource(null);setError("");if(!assetId||!generation||!access)return;
  const controller=new AbortController(),element=audio.current;let url:string|undefined;
  void fetch("/api/v1/media/"+assetId,{headers:{Authorization:"Bearer "+access},signal:controller.signal,cache:"no-store"}).then(r=>{if(!r.ok)throw Error("Аудио недоступно");return r.blob()}).then(b=>{if(controller.signal.aborted)return;url=URL.createObjectURL(b);setSource({assetId,generation,access,url})}).catch(e=>{if(!controller.signal.aborted)setError(String(e.message))});
  return()=>{controller.abort();element?.pause();if(url)URL.revokeObjectURL(url)};
 },[assetId,generation,access]);
 const sync=()=>{
  const el=audio.current,p=current.current;
  if(!el||!p||!src||p.assetId!==assetId||p.generation!==generation||el.getAttribute("src")!==src||el.readyState<1)return;
  const seconds=(p.positionMs+(p.paused?0:Math.max(0,Date.now()-p.startedAt)))/1000;
  if(Number.isFinite(el.duration)&&el.duration>0){
   const desired=p.loop?seconds%el.duration:Math.min(seconds,el.duration);
   if(Math.abs(el.currentTime-desired)>1)el.currentTime=desired;
   if(!p.loop&&seconds>=el.duration){el.pause();return}
  }
  if(!enabled||p.paused){el.pause();return}
  if(el.paused)void el.play().catch(()=>setError("Нажмите «Включить звук» для разрешения браузера"));
 };
 useEffect(()=>{const el=audio.current;if(el){el.volume=volume;el.loop=!!playback?.loop}},[volume,playback?.loop,src]);
 useEffect(()=>{if(!src)return;sync();const timer=setInterval(sync,2000);return()=>clearInterval(timer)},[src,enabled,playback?.generation,playback?.paused,playback?.startedAt,playback?.positionMs,playback?.loop]);

 const enable=()=>{setEnabled(true);setError("");if(src&&current.current?.generation===generation&&!current.current?.paused)void audio.current?.play().catch(()=>setError("Браузер не разрешил воспроизведение"))};
 const disable=()=>{setEnabled(false);audio.current?.pause()};
 return {audio,src,sync,volume,setVolume,error,setError,enable,disable};
}
