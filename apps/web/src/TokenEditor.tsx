import {useEffect,useState} from "react";
import type {Command,Snapshot,Token} from "@loreforge/contracts";
type WithoutId<T>=T extends unknown?Omit<T,"id">:never;
export function TokenEditor({token,snapshot,playerIds,send}:{token:Token;snapshot:Snapshot;playerIds:string[];send:(c:WithoutId<Command>)=>void}){
 const [name,setName]=useState(token.name),[owner,setOwner]=useState(token.owner),[hidden,setHidden]=useState(token.hidden),[actorId,setActorId]=useState(token.actorId??""),[darkvision,setDarkvision]=useState(token.darkvision??0);
 useEffect(()=>{setName(token.name);setOwner(token.owner);setHidden(token.hidden);setActorId(token.actorId??"");setDarkvision(token.darkvision??0)},[token.id,token.revision]);
 return <section className="panel"><h2>Выбранный токен: {token.name}</h2><form className="toolbar" onSubmit={e=>{e.preventDefault();send({type:"token.update",sceneId:snapshot.scene.id,tokenId:token.id,revision:token.revision,name,owner,hidden,darkvision,actorId:actorId||null})}}>
 <input aria-label="Новое имя токена" required maxLength={80} value={name} onChange={e=>setName(e.target.value)}/>
 <select aria-label="Новый владелец" value={owner} onChange={e=>{setOwner(e.target.value);if(snapshot.characters.find(c=>c.id===actorId)?.owner!==e.target.value)setActorId("")}}>
 <option value="gm">Мастер</option>{[...new Set([...playerIds,...(owner!=="gm"?[owner]:[])])].map(id=><option key={id} value={id}>{id}</option>)}</select>
 <select aria-label="Новый связанный чарник" value={actorId} onChange={e=>{setActorId(e.target.value);const c=snapshot.characters.find(c=>c.id===e.target.value);if(c)setOwner(c.owner)}}><option value="">Без чарника</option>{snapshot.characters.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
 <label>Тёмное зрение (клетки) <input aria-label="Тёмное зрение" type="number" min={0} max={20} required value={darkvision} onChange={e=>setDarkvision(Number(e.target.value))}/></label><label><input type="checkbox" checked={hidden} onChange={e=>setHidden(e.target.checked)}/> Скрыть от игроков</label><button>Сохранить токен</button></form>
 <button onClick={()=>send({type:"token.update",sceneId:snapshot.scene.id,tokenId:token.id,revision:token.revision,name:token.name,owner:token.owner,hidden:!token.hidden,actorId:token.actorId??null})}>{token.hidden?"Показать игрокам":"Скрыть токен"}</button></section>
}
