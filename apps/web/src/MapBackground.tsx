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
export function useMapTiles(snapshot:Snapshot|null,access:string){
 const id=snapshot?.scene.backgroundTilesId,active=!!snapshot?.scene.fog&&!snapshot?.scene.backgroundId;
 const [cache,setCache]=useState<{id:string;access:string;tiles:Record<string,string>}|null>(null);
 const [retry,setRetry]=useState(0);
 const known=cache&&cache.id===id&&cache.access===access?cache.tiles:{};
 const keys=active?[...new Set([...(snapshot?.explored??[]),...(snapshot?.visible??[])].map(c=>c.x+","+c.y))].sort():[];
 const batch=keys.filter(k=>!(k in known)).slice(0,100).join(";");
 useEffect(()=>{
  if(!id||!active||!batch||!access)return;
  const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
  const url="/api/v1/map-tiles/"+encodeURIComponent(id)+"?cells="+encodeURIComponent(batch);
  const retryLater=()=>{if(!controller.signal.aborted)timer=setTimeout(()=>setRetry(n=>n+1),1500)};
  void fetch(url,{headers:{Authorization:"Bearer "+access},signal:controller.signal,cache:"no-store"}).then(r=>{if(!r.ok)throw Error("Map tiles HTTP "+r.status);return r.json() as Promise<Record<string,string>>}).then(data=>{
   if(controller.signal.aborted)return;
   const accepted=Object.fromEntries(batch.split(";").flatMap(k=>typeof data[k]==="string"&&data[k].length>0?[[k,data[k]]]:[]));
   if(Object.keys(accepted).length===0){retryLater();return}
   setCache(old=>({id,access,tiles:{...(old&&old.id===id&&old.access===access?old.tiles:{}),...accepted}}));
  }).catch(retryLater);
  return()=>{controller.abort();if(timer)clearTimeout(timer)};
 },[id,active,batch,access,retry]);
 return Object.fromEntries(keys.flatMap(k=>known[k]?[[k,"data:image/jpeg;base64,"+known[k]]]:[]));
}
async function createTiles(file:File,width:number,height:number){
 const bitmap=await createImageBitmap(file);
 try{
  const canvas=document.createElement("canvas");
  const size=width*height>1600?28:width*height>600?40:64;
  canvas.width=size;canvas.height=size;
  const ctx=canvas.getContext("2d");if(!ctx)throw Error("Canvas unavailable");
  const tiles:{x:number;y:number;jpeg:string}[]=[];
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   ctx.fillStyle="#292b31";ctx.fillRect(0,0,size,size);
   ctx.drawImage(bitmap,x*bitmap.width/width,y*bitmap.height/height,bitmap.width/width,bitmap.height/height,0,0,size,size);
   const jpeg=canvas.toDataURL("image/jpeg",.65).split(",")[1];if(!jpeg)throw Error("Tile encoding failed");
   tiles.push({x,y,jpeg});
  }
  return tiles;
 }finally{bitmap.close()}
}
export async function uploadMapBackground(file:File,scene:{id:string;width:number;height:number},access:string){
 if(file.size>5*1024*1024||!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error("PNG, JPEG или WebP, до 5 МБ");
   const r=await fetch("/api/v1/map-background",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":file.type,"X-Scene-Id":scene.id},body:file});
   if(!r.ok){const detail=await r.json().catch(()=>({error:"Upload failed"}));throw Error(detail.error??"Upload failed")}
   const {assetId}=await r.json() as {assetId:string};
   const tiles=await createTiles(file,scene.width,scene.height);
   const packed=JSON.stringify({sceneId:scene.id,tiles});
   if(new Blob([packed]).size>8*1024*1024)throw Error("Исходник сохранён; плитки превысили лимит. Загрузите более компактную карту.");
   const tr=await fetch("/api/v1/map-tiles/"+assetId,{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},body:packed});
   if(!tr.ok)throw Error("Исходник сохранён; не удалось подготовить плитки тумана. Повторите загрузку карты.");

}
export function MapBackgroundControls({snapshot,access,send}:{snapshot:Snapshot;access:string;send:(c:WithoutId<Command>)=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const upload=async(file:File)=>{
  setError("");if(file.size>5*1024*1024||!["image/png","image/jpeg","image/webp"].includes(file.type)){setError("PNG, JPEG или WebP, до 5 МБ");return}
  setBusy(true);
  try{
   await uploadMapBackground(file,snapshot.scene,access);
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 };
 return <details><summary>Фоновая карта (изображение)</summary><div className="toolbar"><input aria-label="Загрузить карту" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void upload(f)}}/>{snapshot.scene.backgroundId&&<button disabled={busy} onClick={()=>send({type:"map.background",sceneId:snapshot.scene.id,backgroundId:null})}>Убрать фон</button>}</div>{busy&&<p>Загрузка…</p>}{error&&<p role="alert">{error}</p>}<small>Изображение растягивается до размеров сетки. При выключенном тумане весь фон виден игрокам; не загружайте на публичную карту секретные сведения. При включённом тумане исходное изображение доступно только GM, игрокам передаются только исследованные клетки (если подготовлены плитки). Включайте туман до входа игроков. Загруженные ранее изображения сохраняются для отмены правок и резервных копий.</small></details>
}
