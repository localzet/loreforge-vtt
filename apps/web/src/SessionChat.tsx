import {useState,useRef,useEffect} from "react";
import type {Command,Principal,Snapshot} from "@loreforge/contracts";
type WithoutId<T>=T extends unknown?Omit<T,"id">:never;
export function SessionChat({snapshot,principal,send}:{snapshot:Snapshot;principal:Principal;send:(c:WithoutId<Command>)=>void}){
 const [message,setMessage]=useState(""),[whisper,setWhisper]=useState(false),log=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight},[snapshot.chat]);
 return <section className="panel"><h2>Чат сессии</h2><div className="chat-log" ref={log} role="log" aria-live="polite">{snapshot.chat.map(m=><article key={m.id}><small>{m.by} · {new Date(m.at).toLocaleTimeString()} {m.private?"🔒 GM":""}</small><p>{m.text}</p></article>)}</div>
 {principal.role!=="display"&&<form onSubmit={e=>{e.preventDefault();if(!message.trim())return;send({type:"chat.send",text:message,private:whisper});setMessage("")}}><textarea aria-label="Сообщение" placeholder="Написать сообщение…" maxLength={2000} required value={message} onChange={e=>setMessage(e.target.value)}/><div className="toolbar"><label><input type="checkbox" checked={whisper} onChange={e=>setWhisper(e.target.checked)}/>{principal.role==="gm"?"Личная заметка GM":"Только GM"}</label><button>Отправить</button></div></form>}</section>
}
