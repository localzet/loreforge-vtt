import {CustomSheetFields} from "./SheetTemplates";
import {CharacterListEditor} from "./CharacterListEditor";
import "./character-editor.css";
import {cleanSheetList,skillLabels} from "./characterFields";
import {ClassBuilder} from "./ClassBuilder";
import {AttackProfiles,AttackResolver} from "./AttackStudio";
import {VitalsEditor,CharacterActions} from "./CharacterVitals";
import {useEffect,useState} from "react";
import {abilityKeys,skillKeys} from "@loreforge/contracts";
import type {Character,Command,Principal,SheetInput,RollMode,SheetTemplate,Snapshot,Receipt} from "@loreforge/contracts";
import {abilityModifier,proficiencyBonus,skillModifier,saveModifier,pointBuyTotal} from "@loreforge/rules-dnd5e";
type WithoutId<T>=T extends unknown?Omit<T,"id">:never;
const blank=():SheetInput=>({name:"",ruleset:"dnd5e-2024",owner:"player",level:1,className:"",abilities:{str:10,dex:10,con:10,int:10,wis:10,cha:10},skills:{},savingThrows:[],hp:10,maxHp:10,armorClass:10,speed:30,inventory:[],spells:[],notes:""});
const ru={str:"Сила",dex:"Ловкость",con:"Телосложение",int:"Интеллект",wis:"Мудрость",cha:"Харизма"};
const sign=(n:number)=>n>=0?"+"+n:String(n);
export function Characters({characters,principal,playerIds,templates,snapshot,send}:{snapshot:Snapshot;characters:Character[];principal:Principal;playerIds:string[];templates:SheetTemplate[];send:(c:WithoutId<Command>,onResult?:(receipt:Receipt|null)=>void)=>void}){
 const [id,setId]=useState(""),[sheet,setSheet]=useState<SheetInput>(blank),[revision,setRevision]=useState(0),[dirty,setDirty]=useState(false),[rollMode,setRollMode]=useState<RollMode>("normal"),[privateRoll,setPrivateRoll]=useState(false),[saving,setSaving]=useState(false);
 const current=characters.find(a=>a.id===id);
 useEffect(()=>{if(current&&!dirty){const {id:_,revision,timedConditions:_timed,...data}=current;setSheet(data);setRevision(revision)}},[current,dirty]);
 const select=(next:string)=>{setId(next);setDirty(false);const actor=characters.find(a=>a.id===next);if(actor){const {id:_,revision,timedConditions:_timed,...data}=actor;setSheet(data);setRevision(revision)}else{setSheet(blank());setRevision(0)}};
 const edit=(patch:Partial<SheetInput>)=>{setSheet(s=>({...s,...patch}));setDirty(true)};
 if(principal.role!=="gm"&&!characters.length)return <section className="panel"><h2>Чарники</h2><p>Мастер ещё не назначил персонажа.</p></section>;
 const allowed=principal.role==="gm"||!!current;
 const stale=!!id&&(!current||current.revision!==revision);
 const save=()=>{
  if(saving||stale)return;
  setSaving(true);const prepared={...sheet,inventory:cleanSheetList(sheet.inventory),spells:cleanSheetList(sheet.spells)};
  send(id?{type:"character.update",actorId:id,revision,sheet:prepared}:{type:"character.create",sheet:prepared},receipt=>{
   setSaving(false);
   if(!receipt)return; // Keep local draft on failure or uncertain delivery.
   if(!id&&receipt.resourceId)setId(receipt.resourceId);
   setSheet(prepared);setDirty(false);
  });
 };
 const check=(label:string,modifier:number)=>send({type:"dice.roll",sides:20,count:1,modifier,private:privateRoll,mode:rollMode,label:sheet.name+": "+label});
 let points:string;try{points=pointBuyTotal(Object.values(sheet.abilities))+" / 27"}catch{points="Вне Point Buy"}
 return <section className="panel character-editor"><h2>Чарники D&D</h2><div className="toolbar"><select aria-label="Персонаж" disabled={saving} value={id} onChange={e=>{if(!dirty||confirm("Отбросить несохранённые изменения?"))select(e.target.value)}}><option value="">{principal.role==="gm"?"Новый персонаж":"Выберите персонажа"}</option>{characters.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>{stale&&dirty&&<button disabled={saving} onClick={()=>{if(confirm("Загрузить сохранённую версию и отбросить локальные изменения?"))select(current?id:"")}}>Есть новая версия — загрузить</button>}{dirty&&<span role="status">Несохранённые изменения</span>}</div>
 {allowed&&<form onSubmit={e=>{e.preventDefault();save()}}><fieldset className="character-form" disabled={saving}>
 <div className="toolbar"><input aria-label="Имя персонажа" placeholder="Имя" required value={sheet.name} maxLength={120} onChange={e=>edit({name:e.target.value})}/><input aria-label="Класс персонажа" placeholder="Класс" value={sheet.className} onChange={e=>edit({className:e.target.value})}/><select aria-label="Редакция D&D" value={sheet.ruleset} onChange={e=>edit({ruleset:e.target.value as SheetInput["ruleset"]})}><option value="dnd5e-2014">2014</option><option value="dnd5e-2024">2024</option></select>{principal.role==="gm"&&<select aria-label="Владелец персонажа" value={sheet.owner} onChange={e=>edit({owner:e.target.value as SheetInput["owner"]})}><option value="gm">Мастер</option>{[...new Set([...playerIds,...(sheet.owner!=="gm"?[sheet.owner]:[])])].map(id=><option key={id} value={id}>{id==="player"?"Игрок (общий)":id.replace("player:","")}</option>)}</select>}</div>
 <div className="toolbar"><label>Уровень <input required type="number" min={1} max={20} value={sheet.level} disabled={!!sheet.classLevels?.length} onChange={e=>edit({level:e.target.valueAsNumber||1})}/></label><span>Владение {sign(proficiencyBonus(Math.max(1,Math.min(20,sheet.level))))}</span><label>HP <input required type="number" min={0} max={sheet.maxHp} value={sheet.hp} onChange={e=>edit({hp:e.target.valueAsNumber||0})}/></label><label>Max HP <input required type="number" min={1} max={10000} value={sheet.maxHp} onChange={e=>edit({maxHp:e.target.valueAsNumber||1})}/></label><label>КД <input type="number" min={0} max={100} value={sheet.armorClass} onChange={e=>edit({armorClass:e.target.valueAsNumber||0})}/></label><label>Скорость <input type="number" min={0} max={500} value={sheet.speed} onChange={e=>edit({speed:e.target.valueAsNumber||0})}/></label></div>
 <div className="toolbar">{abilityKeys.map(k=><label key={k}>{ru[k]} <input type="number" min={1} max={30} value={sheet.abilities[k]} onChange={e=>edit({abilities:{...sheet.abilities,[k]:Math.min(30,Math.max(1,e.target.valueAsNumber||1))}})}/>{sign(abilityModifier(sheet.abilities[k]))}</label>)}</div>
 <div className="toolbar"><small>Point Buy: {points}</small><button type="button" onClick={()=>edit({abilities:{str:8,dex:8,con:8,int:8,wis:8,cha:8}})}>Сброс Point Buy</button></div>
 <div className="toolbar"><label>Режим проверки <select value={rollMode} onChange={e=>setRollMode(e.target.value as RollMode)}><option value="normal">Обычная</option><option value="advantage">Преимущество</option><option value="disadvantage">Помеха</option></select></label><label><input type="checkbox" checked={privateRoll} onChange={e=>setPrivateRoll(e.target.checked)}/> Скрытый бросок</label></div><details><summary>Навыки и спасброски</summary>{skillKeys.map(k=><div className="skill" key={k}><label>{skillLabels[k]} <select aria-label={"Владение: "+skillLabels[k]} value={sheet.skills[k]??0} onChange={e=>edit({skills:{...sheet.skills,[k]:Number(e.target.value) as 0|1|2}})}><option value={0}>Нет</option><option value={1}>Владение</option><option value={2}>Экспертиза</option></select></label> {sign(skillModifier({...sheet,level:Math.max(1,Math.min(20,sheet.level))},k))}<button type="button" aria-label={"Проверка: "+skillLabels[k]} onClick={()=>check(skillLabels[k],skillModifier({...sheet,level:Math.max(1,Math.min(20,sheet.level))},k))}>D20</button></div>)}{abilityKeys.map(k=><div className="skill" key={k}><label><input type="checkbox" checked={sheet.savingThrows.includes(k)} onChange={e=>edit({savingThrows:e.target.checked?[...sheet.savingThrows,k]:sheet.savingThrows.filter(x=>x!==k)})}/>{ru[k]}</label> {sign(saveModifier({...sheet,level:Math.max(1,Math.min(20,sheet.level))},k))}<button type="button" aria-label={"Спасбросок: "+ru[k]} onClick={()=>check("Спасбросок "+ru[k],saveModifier({...sheet,level:Math.max(1,Math.min(20,sheet.level))},k))}>D20</button></div>)}</details>
 <CharacterListEditor title="Инвентарь" item="Предмет" values={sheet.inventory} change={inventory=>edit({inventory})}/>
 <CharacterListEditor title="Заклинания" item="Заклинание" values={sheet.spells} change={spells=>edit({spells})}/>
 <CustomSheetFields sheet={sheet} edit={edit} templates={templates} gm={principal.role==="gm"}/><ClassBuilder sheet={sheet} edit={edit}/><AttackProfiles sheet={sheet} edit={edit}/><VitalsEditor sheet={sheet} edit={edit} gm={principal.role==="gm"}/><textarea aria-label="Заметки персонажа" placeholder="Заметки" value={sheet.notes} onChange={e=>edit({notes:e.target.value})}/><button disabled={saving||stale}>{saving?"Сохранение…":"Сохранить"}</button></fieldset></form>}
 {current&&principal.role==="gm"&&<AttackResolver key={current.id} actor={current} characters={characters} snapshot={snapshot} send={send}/>}
 {current&&<CharacterActions key={current.id} actor={current} gm={principal.role==="gm"} send={send}/> }</section>
}
