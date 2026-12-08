import {useState} from "react";
import type {AudioLayer,Snapshot,Command} from "@loreforge/contracts";
import {useAudioPlayback} from "./useAudioPlayback";
type Intent<T=Command>=T extends unknown?Omit<T,"id">:never;
export function AudioLayerPanel({channel,title,snapshot,gm,access,send}:{channel:AudioLayer;title:string;snapshot:Snapshot;gm:boolean;access:string;send:(c:Intent)=>void}){
 const playback=snapshot.audioChannels?.[channel],tracks=snapshot.audioTracks??[],track=tracks.find(t=>t.assetId===playback?.assetId);
 const [selected,setSelected]=useState(""),[loop,setLoop]=useState(channel==="ambience");
 const {audio,src,sync,volume,setVolume,error,enable,disable}=useAudioPlayback(playback,access);
 return <details data-audio-channel={channel}><summary>{title} · {track?.name??"Нет трека"}</summary>
 {playback&&<audio key={playback.generation} ref={audio} src={src||undefined} preload="metadata" onLoadedMetadata={sync}/>}
 <p>{track?(playback?.paused?"Пауза":"Воспроизведение"):"Канал свободен"}</p>
 <div className="toolbar"><button type="button" onClick={enable}>Включить: {title}</button><button type="button" onClick={disable}>Выключить: {title}</button><label>Громкость: {title} <input aria-label={"Громкость: "+title} type="range" min={0} max={1} step={.05} value={volume} onChange={e=>setVolume(Number(e.target.value))}/></label></div>
 {gm&&<><label>Трек: {title} <select aria-label={"Трек: "+title} value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Выберите</option>{tracks.map(t=><option key={t.assetId} value={t.assetId}>{t.name}</option>)}</select></label>
 <label><input type="checkbox" checked={loop} onChange={e=>setLoop(e.target.checked)}/> Повтор: {title}</label>
 <button type="button" disabled={!tracks.some(t=>t.assetId===selected)} onClick={()=>send({type:"media.play",assetId:selected,loop,channel})}>Запустить: {title}</button>
 {playback&&<div className="toolbar"><button type="button" onClick={()=>send({type:playback.paused?"media.resume":"media.pause",generation:playback.generation,channel})}>{playback.paused?"Продолжить: ":"Пауза: "}{title}</button><button type="button" onClick={()=>send({type:"media.stop",generation:playback.generation,channel})}>Стоп: {title}</button></div>}</>}
 {error&&<p role="alert">{error}</p>}</details>;
}
