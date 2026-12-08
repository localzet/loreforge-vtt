import {useState} from "react";
import {useAudioPlayback} from "./useAudioPlayback";
import {AudioLayerPanel} from "./AudioLayerPanel";
import {AudioPlaylists} from "./AudioPlaylists";
import type {Command,Receipt,Snapshot} from "@loreforge/contracts";
type WithoutId<T>=T extends unknown?Omit<T,"id">:never;
export function MediaStudio({snapshot,gm,access,send}:{snapshot:Snapshot;gm:boolean;access:string;send:(c:WithoutId<Command>,onResult?:(receipt:Receipt|null)=>void)=>void}){
 const playback=snapshot.audioPlayback,track=snapshot.audioTracks?.find(t=>t.assetId===playback?.assetId);
 const {audio,src,sync,volume,setVolume,error,setError,enable,disable}=useAudioPlayback(playback,access);
 const [busy,setBusy]=useState(false),[loop,setLoop]=useState(true),[editing,setEditing]=useState<string|null>(null),[trackName,setTrackName]=useState("");
 const upload=async(file:File)=>{
  setBusy(true);setError("");try{
   const mime=file.type==="audio/mp3"?"audio/mpeg":file.type==="audio/x-wav"?"audio/wav":file.type||(/\.mp3$/i.test(file.name)?"audio/mpeg":/\.ogg$/i.test(file.name)?"audio/ogg":/\.wav$/i.test(file.name)?"audio/wav":"");
   if(!["audio/mpeg","audio/ogg","audio/wav"].includes(mime)||file.size>16*1024*1024)throw Error("MP3, Ogg или WAV до 16 МБ");
   const response=await fetch("/api/v1/media",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":mime,"X-Track-Name":encodeURIComponent(file.name.slice(0,120))},body:file});
   if(!response.ok)throw Error((await response.json()).error??"Ошибка загрузки");
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 };
 return <section className="panel"><h2>Звук и атмосфера</h2><p>{track?track.name+(playback?.paused?" · пауза":" · воспроизведение"):"Нет активного трека"}</p><audio data-audio-channel="music" key={playback?.generation??"idle"} ref={audio} src={src||undefined} preload="metadata" onLoadedMetadata={sync}/>
 <div className="toolbar"><button onClick={enable}>Включить звук</button><button onClick={disable}>Выключить звук</button><label>Громкость <input aria-label="Громкость" type="range" min={0} max={1} step={.05} value={volume} onChange={e=>setVolume(Number(e.target.value))}/></label></div>
 {gm&&<><div className="toolbar"><input aria-label="Загрузить аудио" type="file" accept=".mp3,.ogg,.wav,audio/mpeg,audio/ogg,audio/wav" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void upload(f)}}/><label><input type="checkbox" checked={loop} onChange={e=>setLoop(e.target.checked)}/> Повтор</label></div>{(snapshot.audioTracks??[]).map(t=><div key={t.assetId} className="toolbar"><span>{t.name}</span><button onClick={()=>send({type:"media.play",assetId:t.assetId,loop})}>Воспроизвести</button><button onClick={()=>{setEditing(t.assetId);setTrackName(t.name)}}>Переименовать</button><button onClick={()=>{if(window.confirm("Удалить аудиофайл из кампании? Если он играет, воспроизведение остановится.")){send({type:"media.remove",assetId:t.assetId});if(editing===t.assetId)setEditing(null)}}}>Удалить</button>{editing===t.assetId&&<form className="toolbar" onSubmit={e=>{e.preventDefault();if(!trackName.trim())return;send({type:"media.rename",assetId:t.assetId,name:trackName});setEditing(null)}}><input aria-label="Новое имя трека" required maxLength={120} value={trackName} onChange={e=>setTrackName(e.target.value)}/><button disabled={!trackName.trim()}>Сохранить</button><button type="button" onClick={()=>setEditing(null)}>Отмена</button></form>}</div>)}{playback&&<div className="toolbar"><button onClick={()=>send({type:playback.paused?"media.resume":"media.pause",generation:playback.generation})}>{playback.paused?"Продолжить":"Пауза"}</button><button onClick={()=>send({type:"media.stop",generation:playback.generation})}>Стоп</button></div>}<AudioPlaylists snapshot={snapshot} send={send}/><small>Загружайте только собственные или разрешённые для вашей группы файлы. До 32 треков, 128 МБ на кампанию.</small></>}
 <AudioLayerPanel channel="ambience" title="Атмосфера" snapshot={snapshot} gm={gm} access={access} send={send}/>
 <AudioLayerPanel channel="effects" title="Эффекты" snapshot={snapshot} gm={gm} access={access} send={send}/>
 {error&&<p role="alert">{error}</p>}</section>
}
