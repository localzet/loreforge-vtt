import {useState} from "react";
import type {ActionCost,CombatCostRef,Snapshot} from "@loreforge/contracts";
export function ActionCostField({value,onChange}:{value?:ActionCost;onChange:(value:ActionCost|undefined)=>void}){
 return <label>Стоимость в бою <select value={value??""} onChange={e=>onChange(e.target.value as ActionCost||undefined)}><option value="">Не списывать</option><option value="action">Действие</option><option value="bonus">Бонусное действие</option><option value="reaction">Реакция</option></select></label>
}
export function useCombatCost(snapshot:Snapshot,actorId:string|undefined,kind:ActionCost|undefined){
 const [chosen,setChosen]=useState("");
 const combat=snapshot.combat;
 const entries=kind&&actorId&&combat?.phase==="active"?combat.combatants.filter(a=>snapshot.tokens.some(t=>t.id===a.tokenId&&t.actorId===actorId)):[];
 const entry=entries.find(a=>a.tokenId===chosen)??entries.find(a=>a.tokenId===combat?.turnTokenId)??entries[0];
 const ref:CombatCostRef|undefined=entry&&combat?{sceneId:snapshot.scene.id,combatId:combat.id,tokenId:entry.tokenId,round:combat.round,economyRevision:entry.economyRevision??0}:undefined;
 const available=!!kind&&!!entry?(entry.economy?.[kind]??1)>0&&(kind==="reaction"||combat?.turnTokenId===entry.tokenId):true;
 const control=entry&&kind?<div className="toolbar"><label>Токен источника <select value={entry.tokenId} onChange={e=>setChosen(e.target.value)}>{entries.map(a=><option key={a.tokenId} value={a.tokenId}>{snapshot.tokens.find(t=>t.id===a.tokenId)?.name}</option>)}</select></label><small>{available?"Будет списано: "+{action:"действие",bonus:"бонусное действие",reaction:"реакция"}[kind]:"Недоступно: очередь хода или исчерпанный ресурс"}</small></div>:null;
 return {ref,available,control};
}
