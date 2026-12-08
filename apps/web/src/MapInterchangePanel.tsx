import {useState} from "react";
import type {Snapshot} from "@loreforge/contracts";
import {parseMapFile,toPortableMap,encodeImage,imageFile} from "./mapInterchange";
import type {PortableMap} from "./mapInterchange";
import {uploadMapBackground} from "./MapBackground";
import {uploadAssetPack,exportAssetPack} from "./mapAssetFiles";
export function MapInterchangePanel({snapshot,access}:{snapshot:Snapshot;access:string}){
 const [pending,setPending]=useState<PortableMap|null>(null),[warnings,setWarnings]=useState<string[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(""),[status,setStatus]=useState("");
 const preview=async(f:File)=>{setPending(null);setError("");setStatus("");try{if(f.size>8*1024*1024)throw Error("Файл больше 8 МБ");const parsed=parseMapFile(JSON.parse(await f.text()),f.name.replace(/\.[^.]+$/,""));if(parsed.file.background){const bitmap=await createImageBitmap(imageFile(parsed.file.background));try{if(bitmap.width>8192||bitmap.height>8192)throw Error("Изображение слишком большое")}finally{bitmap.close()}}setPending(parsed.file);setWarnings(parsed.warnings)}catch(e){setError((e as Error).message)}};
 const doImport=async()=>{if(!pending||busy)return;setBusy(true);setError("");try{
  const ids=pending.assetPack?await uploadAssetPack(pending.assetPack,access):{};
  const map={...pending.map,terrainArt:pending.map.terrainArt?{...pending.map.terrainArt,atlases:pending.map.terrainArt.atlases.map(a=>({...a,assetId:ids[a.assetId]!}))}:undefined,objects:pending.map.objects.map(o=>({...o,...(o.assetId?{assetId:ids[o.assetId]}:{})}))};
  if([...pending.map.objects,...(pending.map.terrainArt?.atlases??[])].some(o=>o.assetId&&!ids[o.assetId]))throw Error("Не удалось сопоставить ассеты");
  const r=await fetch("/api/v1/commands",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},body:JSON.stringify({id:crypto.randomUUID(),type:"scene.import",map})});
  const data=await r.json();if(!r.ok||!data.resourceId)throw Error(data.error??"Импорт не выполнен");setPending(null);setStatus("Геометрия импортирована. Новая сцена закрыта туманом.");
  if(pending.background)await uploadMapBackground(imageFile(pending.background),{id:data.resourceId,width:pending.map.width,height:pending.map.height},access);
  setStatus("Новая карта импортирована.");
 }catch(e){setError((e as Error).message)}finally{setBusy(false)}};
 const download=async()=>{setBusy(true);setError("");try{
  const file:PortableMap={map:toPortableMap(snapshot)};
  const ids=new Set([...file.map.objects,...(file.map.terrainArt?.atlases??[])].flatMap(o=>o.assetId?[o.assetId]:[])),assets=(snapshot.mapAssets??[]).filter(a=>ids.has(a.assetId));
  if(ids.size!==assets.length)throw Error("Отсутствуют метаданные ассетов");
  if(assets.length)file.assetPack=await exportAssetPack(assets,access);
  if(snapshot.scene.backgroundId){const r=await fetch("/api/v1/map-background/"+snapshot.scene.backgroundId,{headers:{Authorization:"Bearer "+access}});if(!r.ok)throw Error("Фон недоступен");file.background=await encodeImage(await r.blob())}
  const payload=new Blob([JSON.stringify(file)],{type:"application/json"});if(payload.size>8*1024*1024)throw Error("Карта превышает 8 МиБ; используйте архив кампании или холодную резервную копию");
  const url=URL.createObjectURL(payload),a=document.createElement("a");a.href=url;a.download=snapshot.scene.name.replace(/[^\p{L}\p{N}_-]/gu,"_")+".loreforge-map.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }catch(e){setError((e as Error).message)}finally{setBusy(false)}};
 return <details><summary>Импорт и экспорт карт</summary><div className="toolbar"><input aria-label="Импорт карты" type="file" accept=".json,.uvtt,.dd2vtt,.df2vtt" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void preview(f)}}/><button disabled={busy} onClick={()=>void download()}>Экспорт текущей карты</button></div>
 {pending&&<article><strong>{pending.map.name}</strong><p>{pending.map.width}×{pending.map.height} · {pending.map.walls.length} стен · {pending.map.lights.length} источников · {pending.map.objects.length} объектов</p>{warnings.map(w=><p key={w}>{w}</p>)}<button disabled={busy} onClick={()=>void doImport()}>Импортировать как новую сцену</button><button disabled={busy} onClick={()=>setPending(null)}>Отмена</button></article>}{error&&<p role="alert">{error}</p>}{status&&<p role="status">{status}</p>}<small>Токены, персонажи, история боя и раскрытый туман не экспортируются. Фон может содержать секретные данные мастера.</small></details>
}
