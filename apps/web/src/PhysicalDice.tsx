import {useState} from "react";
import type {Command} from "@loreforge/contracts";
type WithoutId<T>=T extends unknown?Omit<T,"id">:never;
type Sides=4|6|8|10|12|20|100;
export function PhysicalDice({send,privateRoll,modifier}:{send:(c:WithoutId<Command>)=>void;privateRoll:boolean;modifier:number}){
 const [sides,setSides]=useState<Sides>(20),[raw,setRaw]=useState(""),[label,setLabel]=useState("");
 const values=raw.trim()?raw.trim().split(/[ ,;]+/).map(Number):[];
 const valid=values.length>=1&&values.length<=20&&values.every(v=>Number.isInteger(v)&&v>=1&&v<=sides);
 return <details><summary>Физические кубики</summary><form onSubmit={e=>{e.preventDefault();if(!valid)return;send({type:"dice.manual",sides,values,modifier,private:privateRoll,label});setRaw("")}}><div className="toolbar"><select value={sides} onChange={e=>setSides(Number(e.target.value) as Sides)}>{[4,6,8,10,12,20,100].map(s=><option key={s} value={s}>D{s}</option>)}</select><input aria-label="Выпавшие значения" placeholder="Например: 4, 17" value={raw} onChange={e=>setRaw(e.target.value)} required/><input placeholder="Назначение броска" maxLength={120} value={label} onChange={e=>setLabel(e.target.value)}/><button disabled={!valid}>Записать</button></div><small>Результат вводится вручную и помечается в журнале. Модификатор и видимость — из панели кубиков.</small></form></details>
}
