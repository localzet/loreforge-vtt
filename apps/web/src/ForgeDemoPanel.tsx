import {useState} from "react";
import type {Command,Receipt,Snapshot} from "@loreforge/contracts";
import {demoWorld} from "./forgeDemo";
type WithoutId<T>=T extends unknown?Omit<T,"id">:never;
export function ForgeDemoPanel({snapshot,send,onCreated}:{snapshot:Snapshot;send:(c:WithoutId<Command>,onResult?:(r:Receipt|null)=>void)=>void;onCreated:()=>void}){
 const [name,setName]=useState("Крепость Вороньего Пика"),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const valid=name.trim().length>0&&!snapshot.scenes.some(s=>s.name.startsWith("Forge: "+name.trim().slice(0,70)+" · "));
 return <details className="forge-demo"><summary>Готовая многоэтажная локация</summary><p className="muted">Катакомбы, таверна и верхняя галерея. Реальные модели, текстуры, стены, двери, свет. Создаёт три новые сцены одной транзакцией; исходную сцену не удаляет.</p><form onSubmit={e=>{e.preventDefault();if(!valid||busy||snapshot.combat||snapshot.scenes.length>28)return;if(!window.confirm("Создать 3 сцены и переключить игроков на таверну?"))return;setError("");try{const maps=demoWorld(name);setBusy(true);send({type:"scene.importStack",sceneId:snapshot.scene.id,maps,activeIndex:1},receipt=>{setBusy(false);if(receipt)onCreated();else setError("Сервер не подтвердил создание локации")})}catch(e){setError(String(e))}}}><input aria-label="Название готовой локации" value={name} onChange={e=>setName(e.target.value)} maxLength={70}/><button className="primary" disabled={!valid||busy||!!snapshot.combat||snapshot.scenes.length>28}>{busy?"Создание…":"Создать три этажа"}</button></form>{!valid&&<small>Введите уникальное имя локации.</small>}{snapshot.combat&&<small>Сначала завершите бой.</small>}{error&&<p role="alert">{error}</p>}</details>
}
