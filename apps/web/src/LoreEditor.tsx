import {useEffect,useState} from "react";
import {entityKind} from "@loreforge/contracts";
import type {Command,Entity,EntityInput,Snapshot} from "@loreforge/contracts";
type WithoutId<T>=T extends unknown?Omit<T,"id">:never;
const types:Record<EntityInput["kind"],string>={npc:"NPC",character:"Персонаж",deity:"Божество",pantheon:"Пантеон",faction:"Фракция",location:"Локация",quest:"Квест",event:"Событие",item:"Предмет",lore:"Лор",journal:"Журнал"};
export function LoreEditor({snapshot,gm,send}:{snapshot:Snapshot;gm:boolean;send:(c:WithoutId<Command>)=>void}){
 const [query,setQuery]=useState(""),[kind,setKind]=useState(""),[id,setId]=useState(""),[draft,setDraft]=useState<EntityInput|null>(null),[revision,setRevision]=useState(0);
 const entity=snapshot.entities.find(e=>e.id===id);
 const open=(e:Entity)=>{const {id,revision,...data}=e;setId(id);setRevision(revision);setDraft(data)};
 useEffect(()=>{if(!entity&&id){setId("");setDraft(null)}},[entity,id]);
 const list=snapshot.entities.filter(e=>(!kind||e.kind===kind)&&(!query||(e.name+" "+e.description).toLowerCase().includes(query.toLowerCase()))).slice().sort((a,b)=>a.date&&b.date?a.date.localeCompare(b.date):a.date?-1:b.date?1:a.name.localeCompare(b.name));
 return <><div className="toolbar"><input placeholder="Поиск по лору" value={query} onChange={e=>setQuery(e.target.value)}/><select value={kind} onChange={e=>setKind(e.target.value)}><option value="">Все категории</option>{entityKind.options.map(k=><option key={k} value={k}>{types[k]}</option>)}</select></div>
 {gm&&<button onClick={()=>{setId("");setRevision(0);setDraft({name:"",kind:"journal",description:"",visibility:"gm"})}}>Новая запись</button>}
 <div className="entity-list">{list.slice(0,200).map(e=><article key={e.id}><small>{types[e.kind]} · {e.visibility} {e.date&&" · "+e.date} {e.status&&" · "+e.status}</small><h3>{e.name}</h3><p>{e.description.slice(0,400)}{e.description.length>400?"…":""}</p><button onClick={()=>open(e)}>{gm?"Открыть / изменить":"Читать"}</button></article>)}</div>
 {list.length>200&&<small>Показаны первые 200 записей; уточните поиск.</small>}
 {draft&&<article><h3>{id?"Запись":"Новая запись"}</h3>{gm?<form onSubmit={e=>{e.preventDefault();if(id)send({type:"world.update",entityId:id,revision,entity:draft});else send({type:"world.create",entity:draft});setDraft(null);setId("")}}>
 {entity&&entity.revision!==revision&&<p role="alert">Запись изменена. <button type="button" onClick={()=>open(entity)}>Загрузить новую версию</button></p>}
 <div className="toolbar"><select value={draft.kind} onChange={e=>setDraft({...draft,kind:e.target.value as EntityInput["kind"]})}>{entityKind.options.map(k=><option key={k} value={k}>{types[k]}</option>)}</select><input required maxLength={120} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/><select value={draft.visibility} onChange={e=>setDraft({...draft,visibility:e.target.value as EntityInput["visibility"]})}><option value="gm">Тайна GM</option><option value="public">Публичное</option></select></div>
 <div className="toolbar"><input placeholder="Дата мира, например 1492-08-03" maxLength={80} value={draft.date??""} onChange={e=>setDraft({...draft,date:e.target.value||undefined})}/>{draft.kind==="quest"&&<select value={draft.status??"planned"} onChange={e=>setDraft({...draft,status:e.target.value as EntityInput["status"]})}>{[["planned","Запланирован"],["active","В работе"],["completed","Завершён"],["failed","Провален"]].map(([v,n])=><option key={v} value={v}>{n}</option>)}</select>}</div>
 <textarea aria-label="Текст записи" value={draft.description} maxLength={12000} onChange={e=>setDraft({...draft,description:e.target.value})}/><button disabled={!!entity&&entity.revision!==revision}>Сохранить</button></form>:<><h3>{entity?.name}</h3><p>{entity?.description}</p></>}<button onClick={()=>{setDraft(null);setId("")}}>Закрыть</button></article>}
 </>;
}
