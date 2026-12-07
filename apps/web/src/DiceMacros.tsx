import {useState} from "react";
import {parseDiceFormula} from "@loreforge/contracts";
import type {Command,DiceMacro} from "@loreforge/contracts";
type WithoutId<T>=T extends unknown?Omit<T,"id">:never;
export function DiceMacros({macros,owner,privateRoll,send}:{macros:DiceMacro[];owner:string;privateRoll:boolean;send:(c:WithoutId<Command>)=>void}){
 const [formula,setFormula]=useState("2d6+1d8+4"),[name,setName]=useState("");
 let valid=false;try{parseDiceFormula(formula);valid=true}catch{}
 return <details><summary>Формулы и макросы</summary><div className="toolbar"><input aria-label="Формула кубиков" maxLength={160} value={formula} onChange={e=>setFormula(e.target.value)}/><button disabled={!valid} onClick={()=>send({type:"dice.formula",formula,private:privateRoll})}>Бросить формулу</button></div><small>Например, 2d6+1d8+4, 4d6kh3 (три лучших), 2d20kl1 (меньший), 4d6dh1 / 4d6dl1 (отбросить наибольший / наименьший). 2d6r1 — перебросить каждую единицу один раз; 2d6!2 — при максимуме до двух дополнительных бросков на кубик. До 40 исходных кубиков, 80 бросков с дополнительными, 10 групп; один суффикс на группу.</small><div className="toolbar"><input placeholder="Имя макроса" maxLength={80} value={name} onChange={e=>setName(e.target.value)}/><button disabled={!valid||!name.trim()} onClick={()=>send({type:"dice.macro.save",name,formula,private:privateRoll})}>Сохранить макрос</button></div>
 {macros.filter(m=>m.owner===owner).map(m=><div className="toolbar" key={m.id}><button onClick={()=>send({type:"dice.macro.roll",macroId:m.id})}>{m.name} · {m.formula}{m.private?" 🔒":""}</button><button onClick={()=>{setFormula(m.formula);setName(m.name)}}>Копировать формулу</button><button onClick={()=>send({type:"dice.macro.delete",macroId:m.id})}>Удалить</button></div>)}</details>
}
