import {useEffect,useState} from "react";
type Player={id:string;enabled:boolean;source:"env"|"managed"};
type Issued={id:string;token:string};
export function PlayerAccess({access,onChanged}:{access:string;onChanged:(ids:string[])=>void}){
 const [players,setPlayers]=useState<Player[]>([]),[name,setName]=useState(""),[issued,setIssued]=useState<Issued|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const request=async(path:string,body?:object)=>{
  const response=await fetch("/api/v1/players"+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+access,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const data=await response.json();if(!response.ok)throw Error(data.error??"Ошибка доступа");return data;
 };
 const refresh=async()=>{const list=await request("") as Player[];setPlayers(list);onChanged(list.filter(p=>p.enabled).map(p=>p.id))};
 useEffect(()=>{void refresh().catch(e=>setError(String(e.message)))},[access]);
 const action=async(path:string,body:object,showToken:boolean)=>{
  setBusy(true);setError("");setIssued(null);
  try{const data=await request(path,body);if(showToken)setIssued(data);setName("");await refresh()}catch(e){setError((e as Error).message)}finally{setBusy(false)}
 };
 return <section className="panel"><h2>Доступ игроков</h2><p className="muted">У каждого игрока отдельный секрет. При перевыпуске и отзыве активные подключения отключаются; персонажи остаются привязаны к идентификатору.</p>
 <form className="toolbar" onSubmit={e=>{e.preventDefault();void action("",{name},true)}}><input aria-label="Идентификатор игрока" placeholder="Например: alex" pattern="[a-z0-9][a-z0-9_-]{0,39}" required maxLength={40} value={name} onChange={e=>setName(e.target.value)}/><button disabled={busy}>Выдать доступ</button></form>
 {issued&&<article><strong>{issued.id}</strong><p>Секрет показывается только сейчас. Передайте его игроку по защищённому каналу.</p><input aria-label="Новый секрет" readOnly value={issued.token} onFocus={e=>e.target.select()}/><button onClick={()=>{void navigator.clipboard.writeText(issued.token).catch(()=>setError("Скопируйте секрет вручную"))}}>Копировать</button><button onClick={()=>setIssued(null)}>Закрыть</button></article>}
 {error&&<p role="alert">{error}</p>}
 {players.map(p=><div key={p.id} className="toolbar"><strong>{p.id}</strong><small>{p.enabled?"Активен":"Отозван"} · {p.source==="env"?"конфигурация сервера":"управляемый"}</small>{p.source==="managed"&&<><button disabled={busy} onClick={()=>{if(confirm("Перевыпустить секрет? Старый перестанет работать."))void action("/"+encodeURIComponent(p.id)+"/rotate",{},true)}}>{p.enabled?"Перевыпустить":"Восстановить"}</button>{p.enabled&&<button disabled={busy} onClick={()=>{if(confirm("Отозвать доступ игрока?"))void action("/"+encodeURIComponent(p.id)+"/revoke",{},false)}}>Отозвать</button>}</>}</div>)}
 </section>
}
