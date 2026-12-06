import {useEffect,useState} from "react";
import type {Command,Snapshot} from "@loreforge/contracts";
type WithoutId<T>=T extends unknown?Omit<T,"id">:never;
export function useMapBackground(id:string|undefined,access:string){
 const [image,setImage]=useState<{id:string;access:string;url:string}|null>(null);
 useEffect(()=>{
  if(!id||!access){setImage(null);return}
  const controller=new AbortController();let url:string|undefined;
  void fetch("/api/v1/map-background/"+encodeURIComponent(id),{headers:{Authorization:"Bearer "+access},signal:controller.signal}).then(r=>{if(!r.ok)throw Error("Image unavailable");return r.blob()}).then(blob=>{
   if(controller.signal.aborted)return;
   url=URL.createObjectURL(blob);setImage({id,access,url});
  }).catch(()=>{if(!controller.signal.aborted)setImage(null)});
  return()=>{controller.abort();if(url)URL.revokeObjectURL(url)}
 },[id,access]);
 return image&&image.id===id&&image.access===access?image.url:undefined;
}
export function MapBackgroundControls({snapshot,access,send}:{snapshot:Snapshot;access:string;send:(c:WithoutId<Command>)=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const upload=async(file:File)=>{
  setError("");if(file.size>5*1024*1024||!["image/png","image/jpeg","image/webp"].includes(file.type)){setError("PNG, JPEG или WebP, до 5 МБ");return}
  setBusy(true);
  try{
   const r=await fetch("/api/v1/map-background",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":file.type,"X-Scene-Id":snapshot.scene.id},body:file});
   if(!r.ok){const detail=await r.json().catch(()=>({error:"Upload failed"}));throw Error(detail.error??"Upload failed")}
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 };
 return <details><summary>Фоновая карта (изображение)</summary><div className="toolbar"><input aria-label="Загрузить карту" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void upload(f)}}/>{snapshot.scene.backgroundId&&<button disabled={busy} onClick={()=>send({type:"map.background",sceneId:snapshot.scene.id,backgroundId:null})}>Убрать фон</button>}</div>{busy&&<p>Загрузка…</p>}{error&&<p role="alert">{error}</p>}<small>Изображение растягивается до размеров сетки. При выключенном тумане весь фон виден игрокам; не загружайте на публичную карту секретные сведения. При включённом тумане исходное изображение доступно только GM, игроки видят разрешённые тайлы. Включайте туман до входа игроков. Загруженные ранее изображения сохраняются для отмены правок и резервных копий.</small></details>
}
