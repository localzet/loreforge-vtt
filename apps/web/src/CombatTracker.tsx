import {useState} from "react";
import type {Command,Principal,Snapshot} from "@loreforge/contracts";
type WithoutId<T>=T extends unknown?Omit<T,"id">:never;
export function CombatTracker({snapshot,principal,send}:{snapshot:Snapshot;principal:Principal;send:(c:WithoutId<Command>)=>void}){
 const [enforceMovement,setEnforceMovement]=useState(false);
 const gm=principal.role==="gm",sceneId=snapshot.scene.id,c=snapshot.combat;
 return <section className="panel"><h2>Бой</h2>
 {!c?<>{gm&&<><label><input type="checkbox" checked={enforceMovement} onChange={e=>setEnforceMovement(e.target.checked)}/> Ограничивать перемещение в бою</label><button disabled={!snapshot.tokens.length} onClick={()=>send({type:"combat.setup",sceneId,tokenIds:snapshot.tokens.map(t=>t.id),enforceMovement})}>Подготовить бой со всеми токенами</button></>}<p className="muted">Бой не начат.</p></>:<>
 <p>{c.phase==="setup"?"Инициатива":"Раунд "+c.round}</p>
 <ol>{c.combatants.map(a=>{const t=snapshot.tokens.find(t=>t.id===a.tokenId);if(!t)return null;const actor=snapshot.characters.find(x=>x.id===t.actorId);return <li key={a.tokenId}><div className="toolbar"><strong>{c.turnTokenId===a.tokenId?"▶ ":""}{t.name}</strong><span>{a.initiative??"—"}</span>
 {c.phase==="setup"&&(gm||(principal.role==="player"&&t.owner===principal.id&&a.initiative===null))&&<button onClick={()=>send({type:"combat.initiative",sceneId,combatId:c.id,tokenId:t.id})}>D20 + ЛОВ</button>}
 {gm&&c.phase==="setup"&&<input aria-label={"Инициатива "+t.name} type="number" min={-20} max={100} value={a.initiative??""} onChange={e=>{if(e.target.value!=="")send({type:"combat.initiative",sceneId,combatId:c.id,tokenId:t.id,value:Number(e.target.value)})}}/>}
 {actor&&(gm||actor.owner===principal.id)&&<><small>HP {actor.hp}/{actor.maxHp}</small><button onClick={()=>send({type:"character.hp",actorId:actor.id,revision:actor.revision,delta:-1})}>−1 HP</button><button onClick={()=>send({type:"character.hp",actorId:actor.id,revision:actor.revision,delta:1})}>+1 HP</button></>}
 </div>
 {c.phase==="active"&&(gm||(principal.role==="player"&&t.owner===principal.id))&&<div className="toolbar" aria-label={"Экономика действий "+t.name}>{(["action","bonus","reaction"] as const).map(kind=>{
 const remaining=a.economy?.[kind]??1, title={action:"Действие",bonus:"Бонусное",reaction:"Реакция"}[kind];
 const payload={type:"combat.economy" as const,sceneId,combatId:c.id,tokenId:t.id,round:c.round,economyRevision:a.economyRevision??0,kind};
 return <span key={kind} className="action-counter"><small>{title}: {remaining}</small> <button disabled={remaining===0||(!gm&&kind!=="reaction"&&c.turnTokenId!==t.id)} aria-label={"Потратить "+title+" "+t.name} onClick={()=>send({...payload,delta:-1})}>−</button>{gm&&<button disabled={remaining>=5} aria-label={"Восстановить "+title+" "+t.name} onClick={()=>send({...payload,delta:1})}>+</button>}</span>
 })}</div>}
 {c.phase==="active"&&c.enforceMovement&&(gm||principal.role==="player"&&t.owner===principal.id)&&<div className="toolbar"><small>Перемещение: {a.movementRemaining??0} фт · скорость {a.movementBase??0} фт</small><button disabled={c.turnTokenId!==t.id||(a.economy?.action??1)<1||(a.movementBase??0)<=0} onClick={()=>send({type:"combat.dash",context:{sceneId,combatId:c.id,tokenId:t.id,round:c.round,economyRevision:a.economyRevision??0}})}>Рывок (действие)</button></div>}
 </li>})}</ol>
 {c.phase==="active"&&<small>Реакция восстанавливается в начале собственного хода. Сохранённые атаки и правила со стоимостью списывают её автоматически; другие действия учитываются вручную.</small>}
 {gm&&<div className="toolbar">{c.phase==="setup"?<button disabled={c.combatants.some(a=>a.initiative===null)} onClick={()=>send({type:"combat.begin",sceneId,combatId:c.id})}>Начать бой</button>:c.turnTokenId&&<button onClick={()=>send({type:"combat.next",sceneId,combatId:c.id,round:c.round,turnTokenId:c.turnTokenId!})}>Следующий ход</button>}<button onClick={()=>send({type:"combat.end",sceneId,combatId:c.id})}>Завершить бой</button></div>}
 </>}
 </section>
}
