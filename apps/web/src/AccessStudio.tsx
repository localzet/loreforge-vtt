import {useEffect,useState} from "react";
type Scope="public-read"|"gm-read"|"worldbuilder";
type Key={id:string;name:string;scope:Scope;expires:number;enabled:boolean};
type DisplayKey={id:string;name:string;expires:number};
type Invite={id:string;expires:number};
export function AccessStudio({access}:{access:string}){
 const [displays,setDisplays]=useState<DisplayKey[]>([]),[displayName,setDisplayName]=useState(""),[keys,setKeys]=useState<Key[]>([]),[invites,setInvites]=useState<Invite[]>([]),[name,setName]=useState(""),[player,setPlayer]=useState(""),[scope,setScope]=useState<Scope>("public-read"),[days,setDays]=useState(30),[hours,setHours]=useState(24),[secret,setSecret]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const request=async(path:string,method="GET",body?:object)=>{
  const r=await fetch("/api/v1/"+path,{method,headers:{Authorization:"Bearer "+access,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const data=await r.json();if(!r.ok)throw Error(data.error??"Ошибка доступа");return data;
 };
 const refresh=async()=>{const [k,i,d]=await Promise.all([request("mcp-keys"),request("invites"),request("display-keys")]);setKeys(k);setInvites(i);setDisplays(d)};
 useEffect(()=>{void refresh().catch(e=>setError(String(e.message)))},[access]);
 const action=async(path:string,method:string,body?:object)=>{
  setBusy(true);setError("");setSecret("");
  try{const data=await request(path,method,body);setSecret(data.token??data.code??"");await refresh()}catch(e){setError((e as Error).message)}finally{setBusy(false)}
 };
 return <section className="panel"><h2>Приглашения и Codex</h2><h3>Одноразовые приглашения</h3><form className="toolbar" onSubmit={e=>{e.preventDefault();void action("invites","POST",{name:player,hours})}}>
 <input aria-label="Новый игрок" required pattern="[a-z0-9][a-z0-9_-]{0,39}" value={player} onChange={e=>setPlayer(e.target.value)}/><label>Часов <input type="number" min={1} max={168} value={hours} onChange={e=>setHours(Number(e.target.value))}/></label><button disabled={busy}>Создать приглашение</button></form>
 {invites.map(i=><div key={i.id} className="toolbar">{i.id} · до {new Date(i.expires).toLocaleString()} <button disabled={busy} onClick={()=>void action("invites/"+encodeURIComponent(i.id),"DELETE")}>Отозвать приглашение</button></div>)}
 <h3>Общий экран</h3><form className="toolbar" onSubmit={e=>{e.preventDefault();void action("display-keys","POST",{name:displayName,days})}}><input aria-label="Имя экрана" value={displayName} required maxLength={80} onChange={e=>setDisplayName(e.target.value)}/><label>Дней <input type="number" min={1} max={365} value={days} onChange={e=>setDays(Number(e.target.value))}/></label><button disabled={busy}>Выдать ключ экрана</button></form>{displays.map(d=><div key={d.id} className="toolbar">{d.name} · до {new Date(d.expires).toLocaleString()} <button disabled={busy} onClick={()=>void action("display-keys/"+d.id,"DELETE")}>Отозвать экран</button></div>)}
 <h3>Ключи MCP</h3><form className="toolbar" onSubmit={e=>{e.preventDefault();void action("mcp-keys","POST",{name,scope,days})}}><input aria-label="Имя ключа MCP" required maxLength={80} value={name} onChange={e=>setName(e.target.value)}/><select aria-label="Права MCP" value={scope} onChange={e=>setScope(e.target.value as Scope)}><option value="public-read">Публичный лор</option><option value="gm-read">Чтение GM</option><option value="worldbuilder">GM + черновики</option></select><label>Дней <input type="number" min={1} max={365} value={days} onChange={e=>setDays(Number(e.target.value))}/></label><button disabled={busy}>Выдать ключ MCP</button></form>
 {keys.map(k=><div key={k.id} className="toolbar">{k.name} · {k.scope} · {k.expires>Date.now()?new Date(k.expires).toLocaleString():"Истёк"} <button disabled={busy} onClick={()=>{if(confirm("Отозвать MCP-ключ?"))void action("mcp-keys/"+k.id,"DELETE")}}>Отозвать ключ</button></div>)}
 {secret&&<article><p>Секрет показывается один раз. Передайте по защищённому каналу. Приглашение вводится в форме входа, MCP-ключ — в настройке Codex, ключ экрана — в обычной форме входа на общем мониторе.</p><input aria-label="Выданный секрет" readOnly value={secret} onFocus={e=>e.target.select()}/><button onClick={()=>void navigator.clipboard.writeText(secret).catch(()=>setError("Скопируйте вручную"))}>Копировать</button><button onClick={()=>setSecret("")}>Закрыть</button></article>}{error&&<p role="alert">{error}</p>}
 </section>
}
