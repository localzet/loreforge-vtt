import {useState} from "react";
import type {Command,Principal,RuleRequest,RollMode,Snapshot} from "@loreforge/contracts";
import {useCombatCost} from "./CombatCost";
type Intent<T=Command>=T extends unknown?Omit<T,"id">:never;
type Send=(c:Intent)=>void;
function Review({request,snapshot,send}:{request:RuleRequest;snapshot:Snapshot;send:Send}){
 const [targets,setTargets]=useState<Record<string,RollMode>>({});
 const source=snapshot.characters.find(c=>c.id===request.actorId&&c.owner===request.by),rule=snapshot.rules.find(r=>r.id===request.ruleId);
 const active=snapshot.combat?.phase==="active"?snapshot.combat:undefined;
 const stale=!source||!rule?.playerRequestable||source.revision!==request.revision||rule.revision!==request.ruleRevision||request.sceneId!==snapshot.scene.id||active?.id!==request.combat?.id||active?.round!==request.combat?.round;
 const cost=useCombatCost(snapshot,source?.id,rule?.actionCost),eligible=snapshot.characters.filter(c=>c.ruleset===rule?.edition&&!c.vitals?.dead),refs=eligible.filter(c=>c.id in targets).map(c=>({actorId:c.id,revision:c.revision,mode:targets[c.id]!}));
 return <article className="rule-request"><h3>{rule?.name??"Правило недоступно"} · {source?.name??"Источник недоступен"}</h3><p>{request.note||"Без комментария"}</p><small>Игрок: {request.by}</small>{stale?<p role="status">Запрос устарел — отклоните и попросите новый.</p>:<details><summary>Выбрать цели и подтвердить</summary><p>{rule?.description}</p>{eligible.map(c=><div className="toolbar" key={c.id}><label><input type="checkbox" checked={c.id in targets} onChange={e=>setTargets(old=>{const next={...old};if(e.target.checked)next[c.id]="normal";else delete next[c.id];return next})}/>{c.name}</label>{c.id in targets&&<select aria-label={"Спасбросок: "+c.name} value={targets[c.id]} onChange={e=>setTargets(old=>({...old,[c.id]:e.target.value as RollMode}))}><option value="normal">Обычный</option><option value="advantage">Преимущество</option><option value="disadvantage">Помеха</option></select>}</div>)}{cost.control}<button type="button" disabled={!cost.available||refs.length===0||refs.length>20} onClick={()=>{if(confirm("Исполнить правило с выбранными целями и стоимостью?"))send({type:"rule.request.approve",requestId:request.id,targets:refs,combatCost:cost.ref})}}>Утвердить запрос</button></details>}<button type="button" onClick={()=>send({type:"rule.request.cancel",requestId:request.id})}>Отклонить запрос</button></article>
}
export function RuleRequestPanel({snapshot,principal,send}:{snapshot:Snapshot;principal:Principal;send:Send}){
 const [actorId,setActorId]=useState(""),[ruleId,setRuleId]=useState(""),[note,setNote]=useState("");
 const requests=snapshot.ruleRequests??[],actor=snapshot.characters.find(c=>c.id===actorId&&c.owner===principal.id),rules=(snapshot.requestableRules??[]).filter(r=>r.edition===actor?.ruleset),rule=rules.find(r=>r.id===ruleId);
 if(principal.role==="gm")return <section className="panel"><h2>Запросы правил ({requests.length})</h2><p className="muted">Запрос сам по себе ничего не изменяет. Мастер выбирает цели, проверяет условия и подтверждает исполнение.</p>{requests.map(request=><Review key={request.id} request={request} snapshot={snapshot} send={send}/>)}</section>;
 if(principal.role!=="player")return null;
 return <section className="panel"><h2>Запросить действие / Request action</h2><p className="muted">Только правила, явно открытые мастером. Цели опишите словами; мастер проверит их и подтвердит действие.</p><form onSubmit={e=>{e.preventDefault();if(actor&&rule)send({type:"rule.request",sceneId:snapshot.scene.id,actorId:actor.id,revision:actor.revision,ruleId:rule.id,ruleRevision:rule.revision,note})}}>
 <label>Мой персонаж <select value={actorId} onChange={e=>{setActorId(e.target.value);setRuleId("")}}><option value="">Выберите</option>{snapshot.characters.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
 <label>Действие <select value={ruleId} onChange={e=>setRuleId(e.target.value)}><option value="">Выберите</option>{rules.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
 <label>Цель и намерение <textarea maxLength={300} value={note} onChange={e=>setNote(e.target.value)}/></label>
 <button disabled={!actor||!rule||requests.length>=5||requests.some(r=>r.actorId===actorId&&r.ruleId===ruleId)}>Запросить действие</button></form>
 {requests.map(r=><article key={r.id}><p>{(snapshot.requestableRules??[]).find(x=>x.id===r.ruleId)?.name??"Правило недоступно"} · {snapshot.characters.find(c=>c.id===r.actorId)?.name} · ожидает GM</p><p>{r.note}</p><button type="button" onClick={()=>send({type:"rule.request.cancel",requestId:r.id})}>Отменить запрос</button></article>)}</section>
}
