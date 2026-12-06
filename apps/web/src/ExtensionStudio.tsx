import {useState} from "react";
import {extensionPackSchema} from "@loreforge/contracts";
import type {ExtensionPack,Snapshot,Command} from "@loreforge/contracts";
type WithoutId<T>=T extends unknown?Omit<T,"id">:never;
export function ExtensionStudio({snapshot,access,send}:{snapshot:Snapshot;access:string;send:(c:WithoutId<Command>)=>void}){
 const [pack,setPack]=useState<ExtensionPack|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[status,setStatus]=useState("");
 const preview=async(f:File)=>{setPack(null);setError("");setStatus("");try{if(f.size>256*1024)throw Error("Пакет больше 256 КиБ");setPack(extensionPackSchema.parse(JSON.parse(await f.text())))}catch(e){setError((e as Error).message)}};
 const install=async()=>{if(!pack||busy)return;setBusy(true);setError("");try{
  const response=await fetch("/api/v1/commands",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},body:JSON.stringify({id:crypto.randomUUID(),type:"extension.install",pack})});
  const data=await response.json();if(!response.ok)throw Error(data.error??"Установка не выполнена");
  setStatus("Пакет установлен. Правила и шаблоны доступны в соответствующих редакторах.");setPack(null);
 }catch(e){setError((e as Error).message)}finally{setBusy(false)}};
 return <section className="panel"><h2>Пакеты расширений</h2><p className="muted">Декларативные правила и шаблоны чарников. Никакого произвольного JavaScript, сетевого доступа или команд ОС.</p><input aria-label="Импорт расширения" type="file" accept=".json" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void preview(f)}}/>
 {pack&&<article><h3>{pack.manifest.name} {pack.manifest.version}</h3><p>{pack.manifest.key} · {pack.manifest.author} · {pack.manifest.license}</p><p>{pack.manifest.description}</p><details><summary>Правила ({pack.rules.length})</summary>{pack.rules.map((r,i)=><div key={i}><strong>{r.name} · {r.edition}</strong><p>{r.description}</p><pre>{JSON.stringify(r.effects,null,2)}</pre></div>)}</details><details><summary>Шаблоны ({pack.templates.length})</summary>{pack.templates.map((t,i)=><div key={i}><strong>{t.name}</strong><pre>{JSON.stringify(t.fields,null,2)}</pre></div>)}</details><button disabled={busy||snapshot.extensions?.some(e=>e.manifest.key===pack.manifest.key)} onClick={()=>void install()}>Установить</button><button onClick={()=>setPack(null)}>Отклонить</button></article>}
 {(snapshot.extensions??[]).map(e=><article key={e.manifest.key}><h3>{e.manifest.name} {e.manifest.version}</h3><small>{e.manifest.author} · {e.manifest.license}</small><p>{e.ruleIds.filter(id=>snapshot.rules.some(r=>r.id===id)).length} правил · {e.templateIds.filter(id=>snapshot.templates.some(t=>t.id===id)).length} шаблонов</p><button onClick={()=>{if(confirm("Убрать запись пакета? Его правила и шаблоны сохранятся."))send({type:"extension.detach",key:e.manifest.key})}}>Отвязать пакет</button></article>)}
 {error&&<p role="alert">{error}</p>}{status&&<p role="status">{status}</p>}</section>
}
