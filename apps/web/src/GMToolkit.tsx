import {useState} from "react";
import {encounterBudget,averageDice,d20SuccessChance} from "@loreforge/rules-dnd5e";
export function GMToolkit(){
 const [edition,setEdition]=useState<"dnd5e-2014"|"dnd5e-2024">("dnd5e-2024"),[levels,setLevels]=useState("5, 5, 5, 5"),[groups,setGroups]=useState([{xp:450,count:2}]),[mod,setMod]=useState(5),[dc,setDc]=useState(15);
 let result;try{result=encounterBudget(edition,levels.split(",").map(x=>Number(x.trim())),groups)}catch{}
 return <section className="panel"><h2>Инструменты мастера</h2><h3>Калькулятор встречи</h3><div className="toolbar"><select value={edition} onChange={e=>setEdition(e.target.value as typeof edition)}><option value="dnd5e-2014">2014</option><option value="dnd5e-2024">2024</option></select><label>Уровни группы <input value={levels} onChange={e=>setLevels(e.target.value)}/></label></div>
 {groups.map((g,i)=><div className="toolbar" key={i}><label>XP существа <input type="number" min={0} value={g.xp} onChange={e=>setGroups(old=>old.map((v,j)=>j===i?{...v,xp:Number(e.target.value)}:v))}/></label><label>Кол-во <input type="number" min={0} value={g.count} onChange={e=>setGroups(old=>old.map((v,j)=>j===i?{...v,count:Number(e.target.value)}:v))}/></label><button onClick={()=>setGroups(g=>g.filter((_,j)=>i!==j))}>−</button></div>)}
 <button onClick={()=>setGroups(g=>[...g,{xp:100,count:1}])}>Добавить группу</button>
 {result?<p>XP: {result.rawXp} · множитель {result.multiplier} · расчётный XP {result.adjustedXp}<br/>Бюджеты: {result.budget.join(" / ")}<br/>Сложность: <strong>{result.difficulty}</strong></p>:<p>Проверьте уровни и XP.</p>}
 <small>Ориентировочная оценка; не учитывает ресурсы, местность и тактику.</small><h3>Вероятность проверки D20</h3><div className="toolbar"><label>Модификатор <input type="number" value={mod} onChange={e=>setMod(Number(e.target.value))}/></label><label>КС <input type="number" value={dc} onChange={e=>setDc(Number(e.target.value))}/></label></div>
 {(["normal","advantage","disadvantage"] as const).map(m=><p key={m}>{m}: {Math.round(d20SuccessChance(mod,dc,m)*1000)/10}%</p>)}<small>Проверка характеристики, без автоматического критического успеха/провала. Средний 8d6: {averageDice(8,6)}.</small></section>
}
