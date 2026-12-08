import {useState} from "react";
import type {AudioPlaylistInput,Command,Receipt,Snapshot} from "@loreforge/contracts";
type Intent<T=Command>=T extends unknown?Omit<T,"id">:never;
export function AudioPlaylists({snapshot,send}:{snapshot:Snapshot;send:(c:Intent,onResult?:(receipt:Receipt|null)=>void)=>void}){
 const lists=snapshot.audioPlaylists??[],tracks=snapshot.audioTracks??[],playback=snapshot.audioPlayback,active=lists.find(l=>l.id===playback?.playlist?.id&&l.revision===playback.playlist.revision);
 const [id,setId]=useState(""),[revision,setRevision]=useState(0),[draft,setDraft]=useState<AudioPlaylistInput>({name:"",trackIds:[]}),[next,setNext]=useState(""),[saving,setSaving]=useState(false),[auto,setAuto]=useState(false),[baseline,setBaseline]=useState<AudioPlaylistInput>({name:"",trackIds:[]});
 const selected=lists.find(l=>l.id===id),stale=!!id&&(!selected||selected.revision!==revision);
 const dirty=draft.name!==baseline.name||draft.trackIds.length!==baseline.trackIds.length||draft.trackIds.some((trackId,i)=>trackId!==baseline.trackIds[i]);
 const select=(value:string)=>{const l=lists.find(l=>l.id===value);setId(value);setRevision(l?.revision??0);const valueDraft=l?{name:l.name,trackIds:[...l.trackIds]}:{name:"",trackIds:[]};setDraft(valueDraft);setBaseline(valueDraft);setNext("")};
 const move=(i:number,j:number)=>setDraft(d=>{const trackIds=[...d.trackIds];[trackIds[i],trackIds[j]]=[trackIds[j]!,trackIds[i]!];return {...d,trackIds}});
 const valid=!!draft.name.trim()&&draft.trackIds.length>0&&draft.trackIds.every(id=>tracks.some(t=>t.assetId===id));
 const switchTo=(value:string)=>{if(!saving&&(!dirty||confirm("Отказаться от несохранённых изменений плейлиста?")))select(value)};
 const save=()=>{
  if(saving||stale||!valid||(!id&&lists.length>=32))return;
  const submitted={name:draft.name.trim(),trackIds:[...draft.trackIds]};setSaving(true);
  // Не меняем ревизию и черновик до подтверждения сервера.
  send({type:"media.playlist.save",...(id?{playlistId:id,revision}:{}),playlist:submitted},receipt=>{setSaving(false);if(!receipt?.resourceId)return;setId(receipt.resourceId);setRevision(id?revision+1:0);setDraft(submitted);setBaseline(submitted);setNext("")});
 };
 return <details><summary>Плейлисты атмосферы ({lists.length})</summary><p className="muted">Последовательность треков. Мастер переключает треки вручную или включает серверные переходы; клиенты не управляют общей очередью.</p>
 <label>Плейлист <select aria-label="Плейлист" disabled={saving} value={id} onChange={e=>switchTo(e.target.value)}><option value="">Новый плейлист</option>{lists.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
 {stale&&<p role="status">Плейлист изменился. <button type="button" disabled={saving} onClick={()=>switchTo(selected?id:"")}>Загрузить текущую версию</button></p>}
 <fieldset disabled={stale||saving}><legend>Редактирование</legend><label>Название плейлиста <input maxLength={100} value={draft.name} onChange={e=>setDraft(d=>({...d,name:e.target.value}))}/></label>
 <ol>{draft.trackIds.map((assetId,i)=><li key={assetId}><span>{tracks.find(t=>t.assetId===assetId)?.name??"Трек удалён"}</span><div className="toolbar"><button type="button" aria-label={"Трек "+(i+1)+" выше"} disabled={i===0} onClick={()=>move(i,i-1)}>↑</button><button type="button" aria-label={"Трек "+(i+1)+" ниже"} disabled={i===draft.trackIds.length-1} onClick={()=>move(i,i+1)}>↓</button><button type="button" onClick={()=>setDraft(d=>({...d,trackIds:d.trackIds.filter(id=>id!==assetId)}))}>Убрать трек</button></div></li>)}</ol>
 <div className="toolbar"><select aria-label="Добавить трек в плейлист" value={next} onChange={e=>setNext(e.target.value)}><option value="">Выберите трек</option>{tracks.filter(t=>!draft.trackIds.includes(t.assetId)).map(t=><option key={t.assetId} value={t.assetId}>{t.name}</option>)}</select><button type="button" disabled={!next||draft.trackIds.includes(next)||!tracks.some(t=>t.assetId===next)||draft.trackIds.length>=32} onClick={()=>{setDraft(d=>({...d,trackIds:[...d.trackIds,next]}));setNext("")}}>Добавить</button></div>
 <button type="button" disabled={!valid||(!id&&lists.length>=32)||saving} onClick={save}>{saving?"Сохранение…":"Сохранить плейлист"}</button>
 {selected&&<button type="button" onClick={()=>{if(confirm("Удалить плейлист, сохранив аудиофайлы?")){setSaving(true);send({type:"media.playlist.delete",playlistId:selected.id,revision:selected.revision},receipt=>{setSaving(false);if(receipt)select("")})}}}>Удалить плейлист</button>}</fieldset>
 {selected&&!stale&&<label><input type="checkbox" checked={auto} disabled={!selected.trackIds.every(id=>tracks.some(t=>t.assetId===id&&!!t.durationMs))} onChange={e=>setAuto(e.target.checked)}/> Автоматические переходы (только треки с проверенной длительностью)</label>}
 {selected&&!stale&&<div className="toolbar">{selected.trackIds.map((assetId,index)=><button type="button" key={assetId} onClick={()=>send({type:"media.playlist.start",playlistId:selected.id,revision:selected.revision,index,auto:auto&&selected.trackIds.every(id=>tracks.some(t=>t.assetId===id&&!!t.durationMs))})}>{index+1}. {tracks.find(t=>t.assetId===assetId)?.name}</button>)}</div>}
 {active&&playback?.playlist&&<div className="toolbar"><span>{active.name} · {playback.playlist.index+1}/{active.trackIds.length}{playback.playlist.auto?" · авто":""}</span><button type="button" disabled={playback.playlist.index===0} onClick={()=>send({type:"media.playlist.step",generation:playback.generation,direction:-1})}>Предыдущий</button><button type="button" disabled={playback.playlist.index>=active.trackIds.length-1} onClick={()=>send({type:"media.playlist.step",generation:playback.generation,direction:1})}>Следующий</button></div>}</details>
}
