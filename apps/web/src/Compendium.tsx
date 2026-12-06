import {useEffect,useState} from "react";
import type {CompendiumEntry,ContentKind} from "@loreforge/contracts";
type Summary=Omit<CompendiumEntry,"data">;
const categories:Record<ContentKind,string>={spell:"Заклинания",creature:"Существа",item:"Предметы",class:"Классы",species:"Виды",background:"Предыстории",feat:"Черты",condition:"Состояния",rule:"Правила"};
export function Compendium({access}:{access:string}){
 const [query,setQuery]=useState(""),[edition,setEdition]=useState("dnd5e-2024"),[kind,setKind]=useState(""),[entries,setEntries]=useState<Summary[]>([]),[entry,setEntry]=useState<CompendiumEntry|null>(null),[error,setError]=useState("");
 useEffect(()=>{
  const controller=new AbortController();const timer=setTimeout(()=>{const params=new URLSearchParams({query,edition,...(kind?{kind}:{}),limit:"50"});
   void fetch("/api/v1/compendium?"+params,{headers:{Authorization:"Bearer "+access},signal:controller.signal}).then(r=>{if(!r.ok)throw Error("Ошибка справочника");return r.json()}).then(data=>{setEntries(data);setError("")}).catch(e=>{if(!controller.signal.aborted)setError(String(e.message))});
  },200);return()=>{clearTimeout(timer);controller.abort()}
 },[query,edition,kind,access]);
 async function open(id:string){try{const r=await fetch("/api/v1/compendium/"+encodeURIComponent(id),{headers:{Authorization:"Bearer "+access}});if(!r.ok)throw Error("Запись недоступна");setEntry(await r.json())}catch(e){setError((e as Error).message)}}
 return <section className="panel"><h2>Справочник D&D</h2><div className="toolbar"><input placeholder="Поиск RU / EN" value={query} onChange={e=>setQuery(e.target.value)}/><select value={edition} onChange={e=>{setEdition(e.target.value);setEntry(null)}}><option value="dnd5e-2014">2014</option><option value="dnd5e-2024">2024</option></select><select value={kind} onChange={e=>setKind(e.target.value)}><option value="">Все категории</option>{Object.entries(categories).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div>
 {error&&<p role="alert">{error}</p>}<div className="compendium-results">{entries.map(e=><button key={e.id} onClick={()=>void open(e.id)}>{e.nameRu??e.name} <small>{categories[e.kind]}</small></button>)}</div>
 {entry&&<article><h3>{entry.nameRu??entry.name}</h3><small>{entry.name} · {entry.source.document}</small><p>{entry.description}</p><details><summary>Структурированные данные</summary><pre>{JSON.stringify(entry.data,null,2)}</pre></details><p><small>{entry.source.attribution}</small></p><a href={entry.source.url} target="_blank" rel="noreferrer">Официальный SRD</a></article>}
 <p><a href="https://dnd.su/" target="_blank" rel="noreferrer">DnD.su — 2014</a> · <a href="https://next.dnd.su/" target="_blank" rel="noreferrer">DnD.su — 2024</a></p><small>Локальный справочник; полный разрешённый пакет импортируется администратором. Встроенный стартовый набор ограничен.</small></section>
}
