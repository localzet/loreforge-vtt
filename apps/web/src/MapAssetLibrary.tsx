import {useEffect,useState} from "react";
import {mapAssetPackSchema,MAX_MAP_ASSET_BYTES} from "@loreforge/contracts";
import type {MapAsset,MapAssetPack} from "@loreforge/contracts";
import {makeAssetEntry,uploadAssetPack,fetchAsset,exportAssetPack} from "./mapAssetFiles";
import {parseAssetZip} from "./assetZip";
import {assetSources} from "./assetSources";
import {prepareRaster} from "./assetPreparation";
function Thumbnail({asset,access}:{asset:MapAsset;access:string}){
 const [image,setImage]=useState<{id:string;access:string;url:string}|null>(null);
 useEffect(()=>{const controller=new AbortController();let url:string|undefined;
  void fetchAsset(asset.assetId,access,controller.signal).then(b=>{if(controller.signal.aborted)return;url=URL.createObjectURL(b);setImage({id:asset.assetId,access,url})}).catch(()=>{});
  return()=>{controller.abort();if(url)URL.revokeObjectURL(url)};
 },[asset.assetId,access]);
 return image&&image.id===asset.assetId&&image.access===access?<img src={image.url} alt="" className="asset-thumbnail"/>:<span className="asset-thumbnail asset-placeholder" aria-hidden="true">▧</span>;
}
export function MapAssetLibrary({assets,access,onSelect,expanded=false}:{expanded?:boolean;assets:MapAsset[];access:string;onSelect:(a:MapAsset)=>void}){
 const [atlas,setAtlas]=useState(false);
 const [open,setOpen]=useState(expanded),[query,setQuery]=useState(""),[category,setCategory]=useState(""),[page,setPage]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(""),[status,setStatus]=useState(""),[pending,setPending]=useState<MapAssetPack|null>(null);
 const [author,setAuthor]=useState(""),[license,setLicense]=useState(""),[source,setSource]=useState(""),[uploadCategory,setUploadCategory]=useState("Props"),[tags,setTags]=useState(""),[width,setWidth]=useState(1),[height,setHeight]=useState(1),[file,setFile]=useState<File|null>(null),[zipDefaults,setZipDefaults]=useState(false),[packName,setPackName]=useState(""),[batch,setBatch]=useState<File[]>([]);
 const filtered=assets.filter(a=>(!category||a.category===category)&&[a.name,a.author,a.license,a.category,a.pack??"",...a.tags].join(" ").toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
 const lastPage=Math.max(0,Math.ceil(filtered.length/16)-1),index=Math.min(page,lastPage);
 async function prepareImage(){if(!file)return;setBusy(true);setError("");setStatus("");setPending(null);try{
  const image=await prepareRaster(file,atlas);
  const entry=await makeAssetEntry(image,{assetId:crypto.randomUUID(),name:(file.name.replace(/\.[^.]+$/,"")+(atlas?" — Atlas 4×4":"")).slice(0,120),author,license,category:atlas?"Terrain":uploadCategory,tags:tags.split(",").map(t=>t.trim()).filter(Boolean),source,pack:packName||undefined,width,height});
  setPending({format:"loreforge-map-assets",version:1,assets:[entry]});
 }catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function prepareBatch(){
  setBusy(true);setError("");setStatus("");setPending(null);
  try{
   if(!batch.length||batch.length>32||batch.reduce((n,f)=>n+f.size,0)>64*1024*1024)throw Error("Выберите 1–32 исходника общим размером до 64 МиБ");
   const entries:MapAssetPack["assets"]=[];
   for(const f of batch){
    const image=await prepareRaster(f,atlas);
    entries.push(await makeAssetEntry(image,{assetId:crypto.randomUUID(),name:(f.name.replace(/\.[^.]+$/,"")+(atlas?" — Atlas 4×4":"")).slice(0,120),author,license,category:atlas?"Terrain":uploadCategory,tags:tags.split(",").map(t=>t.trim()).filter(Boolean),source,pack:packName||undefined,width,height}));
   }
   const pack=mapAssetPackSchema.parse({format:"loreforge-map-assets",version:1,assets:entries});if(new Blob([JSON.stringify(pack)]).size>8*1024*1024)throw Error("Подготовленный набор больше 8 МиБ; разбейте выборку");setPending(pack);
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 async function preparePack(f:File){setBusy(true);setError("");setStatus("");setPending(null);try{if(f.size>8*1024*1024)throw Error("Набор превышает 8 МиБ");setPending(/\.zip$/i.test(f.name)?await parseAssetZip(f,zipDefaults?{name:"Imported image",author,license,category:uploadCategory,tags:tags.split(",").map(t=>t.trim()).filter(Boolean),source,pack:packName||f.name.slice(0,120),width,height}:undefined):mapAssetPackSchema.parse(JSON.parse(await f.text())))}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function install(){if(!pending||busy)return;setBusy(true);setError("");try{await uploadAssetPack(pending,access);setStatus("Импортировано: "+pending.assets.length);setPending(null);setFile(null);setBatch([])}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function download(){setBusy(true);setError("");try{const pack=await exportAssetPack(filtered,access),raw=JSON.stringify(pack);if(new Blob([raw]).size>8*1024*1024)throw Error("Набор превышает 8 МиБ; уменьшите выборку");const url=URL.createObjectURL(new Blob([raw],{type:"application/json"})),a=document.createElement("a");a.href=url;a.download="loreforge-map-assets.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 const drag=(e:React.DragEvent,a:MapAsset)=>{e.dataTransfer.setData("application/x-loreforge-stamp","asset");e.dataTransfer.effectAllowed="copy";onSelect(a)};
 return <details open={open} onToggle={e=>setOpen(e.currentTarget.open)}><summary>Библиотека изображений / Asset library ({assets.length})</summary>
 {open&&<><div className="toolbar"><input aria-label="Поиск ассетов" placeholder="Поиск по названию, тегам, лицензии" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/><select aria-label="Категория ассетов" value={category} onChange={e=>{setCategory(e.target.value);setPage(0)}}><option value="">Все категории</option>{[...new Set(assets.map(a=>a.category))].sort().map(c=><option key={c}>{c}</option>)}</select><button disabled={busy||!filtered.length||filtered.length>32} onClick={()=>void download()}>Экспорт выборки</button></div>
 <div className="asset-grid">{filtered.slice(index*16,index*16+16).map(a=><button type="button" className="asset-card" key={a.assetId} draggable onDragStart={e=>drag(e,a)} onClick={()=>onSelect(a)} title={a.name+" · "+a.author+" · "+a.license}><Thumbnail asset={a} access={access}/><span>{a.name}</span><small>{a.author} · {a.license}</small></button>)}</div>
 {filtered.length>16&&<div className="toolbar"><button disabled={index===0} onClick={()=>setPage(index-1)}>←</button><small>{index+1} / {lastPage+1}</small><button disabled={index===lastPage} onClick={()=>setPage(index+1)}>→</button></div>}
 {!filtered.length&&<p className="muted">Нет подходящих ассетов. Загрузите разрешённые изображения или набор.</p>}
 <details><summary>Открытые художественные наборы / CC0</summary><p>Скачайте архив с сайта автора, распакуйте локально и выберите нужные изображения. Кнопка заполняет происхождение для файлов именно этого набора, не проверяет их автоматически.</p>{assetSources.map(s=><div key={s.source} className="toolbar"><a href={s.source} target="_blank" rel="noopener noreferrer">{s.name} — {s.license}</a><button type="button" disabled={busy} onClick={()=>{setAuthor(s.author);setLicense(s.license);setSource(s.source);setUploadCategory(s.category);setTags(s.tags.join(", "));setPackName(s.name)}}>Использовать метаданные</button></div>)}</details>
 <details><summary>Загрузить изображение / подготовка текстуры</summary><p className="muted">Исходники автоматически уменьшаются и сжимаются до лимита сервера; маленькие файлы сохраняются без изменений.</p><label><input type="checkbox" checked={atlas} onChange={e=>setAtlas(e.target.checked)}/> Создать 4×4 атлас из бесшовной текстуры</label><form onSubmit={e=>{e.preventDefault();void prepareImage()}}><div className="toolbar"><input aria-label="Файл ассета" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e=>setFile(e.target.files?.[0]??null)}/><label>Автор <input required maxLength={160} value={author} onChange={e=>setAuthor(e.target.value)}/></label><label>Лицензия <input required maxLength={240} value={license} onChange={e=>setLicense(e.target.value)} placeholder="CC0-1.0 / личная лицензия"/></label><label>Источник <input maxLength={400} value={source} onChange={e=>setSource(e.target.value)}/></label><label>Набор <input maxLength={120} value={packName} onChange={e=>setPackName(e.target.value)}/></label><label>Категория <input required maxLength={80} value={uploadCategory} onChange={e=>setUploadCategory(e.target.value)}/></label><label>Теги <input value={tags} onChange={e=>setTags(e.target.value)}/></label><label>Ш <input type="number" min={1} max={20} value={width} onChange={e=>setWidth(Number(e.target.value))}/></label><label>В <input type="number" min={1} max={20} value={height} onChange={e=>setHeight(Number(e.target.value))}/></label><button disabled={busy||!file}>Проверить</button></div></form><div className="toolbar"><label>Несколько изображений <input aria-label="Групповая загрузка ассетов" type="file" multiple accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e=>{setBatch(Array.from(e.target.files??[]));e.target.value=""}}/></label><button disabled={busy||!batch.length||batch.length>32} onClick={()=>void prepareBatch()}>Проверить выборку ({batch.length})</button></div><small>Для групповой загрузки используются указанные выше общие автор, лицензия, категория, набор и габариты.</small></details>
 <div className="toolbar"><label><input type="checkbox" checked={zipDefaults} onChange={e=>setZipDefaults(e.target.checked)}/> ZIP без манифеста: использовать общие метаданные из формы загрузки изображения</label><label>Импорт JSON/ZIP-набора <input aria-label="Импорт набора ассетов" type="file" accept=".json,.zip,application/json,application/zip" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void preparePack(f)}}/></label></div>
 {pending&&<article><strong>Предпросмотр: {pending.assets.length} ассетов</strong><ul>{pending.assets.map(e=><li key={e.asset.assetId}>{e.asset.name} · {e.asset.author} · {e.asset.license}</li>)}</ul><p>Подтвердите, что лицензии разрешают загрузку на сервер и показ вашей игровой группе.</p><button disabled={busy} onClick={()=>void install()}>Импортировать набор</button><button disabled={busy} onClick={()=>setPending(null)}>Отмена</button></article>}
 {status&&<p role="status">{status}</p>}{error&&<p role="alert">{error}</p>}<small>Статические PNG, JPEG, WebP; подготовка локальных исходников до 8192×8192 и 20 МиБ, хранение до 4096×4096 и 512 КиБ на изображение, 256 ассетов и 64 МиБ на кампанию. Набор: до 32 изображений, 8 МиБ. Импорт не подтверждает права на чужие работы.</small></>}
 </details>
}
