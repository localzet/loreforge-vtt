import {useState} from "react";
import type {Snapshot} from "@loreforge/contracts";
export function CampaignArchivePanel({snapshot,access}:{snapshot:Snapshot;access:string}){
 const [file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[status,setStatus]=useState("");
 const download=async()=>{setBusy(true);setError("");try{
  const r=await fetch("/api/v1/campaign/archive",{headers:{Authorization:"Bearer "+access}});if(!r.ok)throw Error((await r.json()).error??"Экспорт невозможен");
  const url=URL.createObjectURL(await r.blob()),a=document.createElement("a");a.href=url;a.download="loreforge-campaign-"+new Date().toISOString().slice(0,10)+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }catch(e){setError((e as Error).message)}finally{setBusy(false)}};
 const restore=async()=>{if(!file||snapshot.sequence!==0||busy||!confirm("Импортировать архив в пустую кампанию? Сцены будут закрыты туманом. Аккаунты и ключи не переносятся."))return;setBusy(true);setError("");setStatus("");try{
  if(file.size>40*1024*1024)throw Error("Архив больше 40 МБ");
  const r=await fetch("/api/v1/campaign/archive",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},body:file});const data=await r.json();
  if(!r.ok)throw Error(data.error??"Импорт невозможен");setStatus("Импорт завершён: "+data.scenes+" сцен, "+data.characters+" персонажей, "+data.entities+" записей.");setFile(null);
 }catch(e){setError((e as Error).message)}finally{setBusy(false)}};
 return <section className="panel"><h2>Перенос кампании</h2><p>Архив содержит мир, персонажей, связи, карты и фон, объекты, правила и макросы, в том числе секретный лор. Не передавайте архив игрокам.</p><button disabled={busy} onClick={()=>void download()}>Экспортировать кампанию</button>
 <fieldset><legend>Импорт только в пустую кампанию</legend><input aria-label="Архив кампании" type="file" accept=".json" disabled={busy||snapshot.sequence!==0} onChange={e=>setFile(e.target.files?.[0]??null)}/><button disabled={busy||snapshot.sequence!==0||!file} onClick={()=>void restore()}>Импортировать архив</button>{snapshot.sequence!==0&&<p>Для восстановления создайте отдельную пустую кампанию. Существующую игру нельзя перезаписать.</p>}</fieldset>{error&&<p role="alert">{error}</p>}{status&&<p role="status">{status}</p>}<small>Токены доступа, активный бой, чат, броски, черновики и undo/redo не входят в переносимый контент. Для полного аварийного восстановления используйте холодный backup.</small></section>
}
