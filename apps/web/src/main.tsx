import {createRoot} from "react-dom/client";
import {useEffect,useState,lazy,Suspense} from "react";
import {io} from "socket.io-client";
import type {Socket} from "socket.io-client";
import type {Command,Principal,Snapshot,Token,EntityInput,Receipt,RollMode} from "@loreforge/contracts";
import {MapInterchangePanel} from "./MapInterchangePanel";
import {MapObjects} from "./MapObjects";
import {MapLayerManager,type ObjectLayer} from "./MapLayerManager";
import {placeStamp,scatterObjects,orderedObjects,type ObjectStamp} from "./mapObjectsModel";
import {MapBackgroundControls,useMapBackground,useMapTiles} from "./MapBackground";
import {Board} from "./Board";
import {SharedAreas} from "./SharedAreas";
import {MapControls,MapToolbar} from "./MapControls";
import {ForgeDemoPanel} from "./ForgeDemoPanel";
import {FloorLinks} from "./FloorLinks";
import type {MapMode} from "./MapControls";
import {LoreEditor} from "./LoreEditor";
import {AccountStudio} from "./AccountStudio";
import type {Account} from "./AccountStudio";
import {CampaignArchivePanel} from "./CampaignArchivePanel";
import {AccessStudio} from "./AccessStudio";
import {PlayerAccess} from "./PlayerAccess";
import {ExtensionStudio} from "./ExtensionStudio";
import {MediaStudio} from "./MediaStudio";
import {SessionChat} from "./SessionChat";
import {DiceMacros} from "./DiceMacros";
import {PhysicalDice} from "./PhysicalDice";
import {TokenEditor} from "./TokenEditor";
import {SheetTemplateStudio} from "./SheetTemplates";
import {RuleRequestPanel} from "./RuleRequests";
import {Characters} from "./Characters";
import {Compendium} from "./Compendium";
import {CombatTracker} from "./CombatTracker";
import {RulesStudio} from "./RulesStudio";
import {GMToolkit} from "./GMToolkit";
import "./style.css";
const DicePreview=lazy(()=>import("./DicePreview"));
const SceneStack=lazy(()=>import("./SceneStack"));
const WorldGraph=lazy(()=>import("./WorldGraph"));
type WithoutId<T>=T extends unknown?Omit<T,"id">:never;
type Intent=WithoutId<Command>;
type Failure={ok:false;error:string};
const workspaces=[["all","Все панели"],["table","Игровой стол"],["character","Чарники и правила"],["world","Мир и Codex"],["settings","Настройки"]] as const;
type Workspace=typeof workspaces[number][0];
const initialWorkspace=():Workspace=>{const view=new URLSearchParams(location.search).get("view");return workspaces.some(w=>w[0]===view)?view as Workspace:"table"};
const kinds=["npc","character","deity","pantheon","faction","location","quest","event","item","lore","journal"] as const;
function App(){
 const [stamp,setStamp]=useState<ObjectStamp|null>(null);
 const [objectSelection,setObjectSelection]=useState<string[]>([]),[selectingObjects,setSelectingObjects]=useState(false),[hiddenObjectLayers,setHiddenObjectLayers]=useState<ObjectLayer[]>([]);
 const [freeMove,setFreeMove]=useState(false),[sessionPane,setSessionPane]=useState<"chat"|"combat"|"media">("chat");
 const [workspace,setWorkspace]=useState<Workspace>(initialWorkspace);
 const [inspectorHost,setInspectorHost]=useState<HTMLDivElement|null>(null),[lightRadius,setLightRadius]=useState(4);
 const [journalId,setJournalId]=useState(""),[journalQuery,setJournalQuery]=useState("");
 const [tableMode,setTableMode]=useState<"play"|"edit"|"3d">("play"),[revealedRoll,setRevealedRoll]=useState<string|null>(null);
 const [account,setAccount]=useState<Account|null>(null),[loginBusy,setLoginBusy]=useState(false);
 const [measurementKind,setMeasurementKind]=useState<"off"|"ruler"|"circle"|"square">("off"),[measureFrom,setMeasureFrom]=useState<{x:number;y:number}|null>(null),[measureTo,setMeasureTo]=useState<{x:number;y:number}|null>(null),[rectTerrain,setRectTerrain]=useState<"stone"|"grass"|"water"|"difficult"|"wall"|"empty">("stone"),[campaignName,setCampaignName]=useState(""),[token,setToken]=useState(""),[access,setAccess]=useState(""),[playerIds,setPlayerIds]=useState<string[]>(["player"]),[principal,setPrincipal]=useState<Principal|null>(null),[snapshot,setSnapshot]=useState<Snapshot|null>(null),[socket,setSocket]=useState<Socket|null>(null),[connected,setConnected]=useState(false),[error,setError]=useState(""),[selected,setSelected]=useState<string|null>(null);
 const [mode,setMode]=useState<MapMode>("move"),[zoom,setZoom]=useState(100),[wallStart,setWallStart]=useState<{x:number;y:number}|null>(null),[name,setName]=useState(""),[owner,setOwner]=useState("player"),[spawnX,setSpawnX]=useState(1),[spawnY,setSpawnY]=useState(1),[hidden,setHidden]=useState(false),[actorId,setActorId]=useState("");
 const [count,setCount]=useState(1),[modifier,setModifier]=useState(0),[privateRoll,setPrivateRoll]=useState(false),[rollMode,setRollMode]=useState<RollMode>("normal");
 const [entity,setEntity]=useState<EntityInput>({kind:"npc",name:"",description:"",visibility:"gm"}),[from,setFrom]=useState(""),[to,setTo]=useState(""),[label,setLabel]=useState("");
 const gm=principal?.role==="gm",display=principal?.role==="display";
 const backgroundUrl=useMapBackground(snapshot?.scene.backgroundId,access);
 const backgroundTiles=useMapTiles(snapshot,access);
 useEffect(()=>()=>{socket?.disconnect()},[socket]);
 // Repair missed snapshots after reconnect or transient transport failures.
 useEffect(()=>{
  if(!access||!principal)return;
  const controller=new AbortController();let busy=false;
  async function refresh(){if(busy)return;busy=true;try{
   const res=await fetch("/api/v1/session",{headers:{Authorization:"Bearer "+access},signal:controller.signal,cache:"no-store"});
   if(controller.signal.aborted)return;
   if(res.status===401){socket?.disconnect();setSocket(null);setAccess("");setPrincipal(null);setSnapshot(null);setConnected(false);setError("Доступ отозван или изменён");return}
   if(!res.ok)return;const data=await res.json() as {snapshot:Snapshot;playerIds?:string[]};if(data.playerIds)setPlayerIds(data.playerIds);
   if(!controller.signal.aborted)setSnapshot(old=>!old||data.snapshot.sequence>old.sequence?data.snapshot:old);
  }catch{}finally{busy=false}}
  const timer=setInterval(()=>void refresh(),3000);
  return()=>{controller.abort();clearInterval(timer)};
 },[access,principal,socket]);
 useEffect(()=>{setStamp(null);setObjectSelection([]);setSelectingObjects(false);setHiddenObjectLayers([]);setSelected(null);setWallStart(null);setSpawnX(1);setSpawnY(1);setMeasureFrom(null);setMeasureTo(null)},[snapshot?.scene.id]);
 function disconnect(){setStamp(null);setObjectSelection([]);setSelectingObjects(false);setHiddenObjectLayers([]);socket?.removeAllListeners();socket?.disconnect();setSocket(null);setAccess("");setPrincipal(null);setSnapshot(null);setSelected(null);setConnected(false)}
 async function connectCredential(credential:string){
  const res=await fetch("/api/v1/session",{headers:{Authorization:"Bearer "+credential}});
  if(!res.ok)throw Error("Вход не выполнен");
  const data=await res.json() as {principal:Principal;snapshot:Snapshot;playerIds?:string[];campaign?:{id:string;name:string}};
  disconnect();
  setCampaignName(data.campaign?.name??"");setPlayerIds(data.playerIds??["player"]);setPrincipal(data.principal);setSnapshot(data.snapshot);setAccess(credential);
  const s=io({auth:{token:credential},autoConnect:false});
  s.on("snapshot",(next:Snapshot)=>setSnapshot(old=>!old||next.sequence>old.sequence?next:old));
  s.on("connect",()=>{setConnected(true);setError("")});s.on("disconnect",()=>setConnected(false));s.on("connect_error",()=>{setConnected(false);setError("Нет соединения с сервером")});setSocket(s);s.connect();setToken("");
 }
 async function login(){
  if(loginBusy)return;setLoginBusy(true);setError("");
  try{
   let credential=token.trim();
   if(credential.startsWith("lfi_")){
    const r=await fetch("/api/v1/invites/redeem",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code:credential})});
    if(!r.ok)throw Error("Приглашение недействительно или истекло");
    const redeemed=await r.json() as {token:string};credential=redeemed.token;setToken(credential);
    // Present the replacement key in a copyable field before entering.
    setError("Приглашение принято. Сохраните новый токен из поля доступа и нажмите «Войти» повторно.");return;
   }
   await connectCredential(credential);
  }catch(e){setError((e as Error).message)}finally{setLoginBusy(false)}
 }
 function send(intent:Intent,onResult?:(receipt:Receipt|null)=>void){
  if(!socket?.connected){setError("Нет соединения");onResult?.(null);return}
  setError("");
  const command={...intent,id:crypto.randomUUID()};
  const attempt=(remaining:number)=>{
   if(!socket.connected){setError("Соединение потеряно; проверьте состояние перед повтором");onResult?.(null);return}
   socket.timeout(5000).emit("command",command,(err:Error|null,receipt:Receipt|Failure)=>{
    if(err){if(remaining&&socket.connected)attempt(remaining-1);else{setError("Нет подтверждения; проверьте состояние перед повтором");onResult?.(null)}}
    else if(!receipt?.ok){setError(receipt?.error??"Некорректное подтверждение");onResult?.(null)}else onResult?.(receipt);
   });
  };
  attempt(1);
 }
 function move(t:Token,x:number,y:number){if(snapshot){
  const c=snapshot.combat,entry=c?.enforceMovement&&c.phase==="active"?c.combatants.find(a=>a.tokenId===t.id):undefined;
  const teleport=!!gm&&freeMove;
  const movementContext=entry&&c&&!teleport?{sceneId:snapshot.scene.id,combatId:c.id,tokenId:t.id,round:c.round,economyRevision:entry.economyRevision??0}:undefined;
  send({type:"token.move",sceneId:snapshot.scene.id,tokenId:t.id,revision:t.revision,x,y,teleport,movementContext});
 }}
 function changeMode(m:MapMode){setStamp(null);setSelectingObjects(false);setMode(m);setWallStart(null);setMeasurementKind("off");setMeasureFrom(null);setMeasureTo(null)}
 function cell(x:number,y:number){
  if(!snapshot)return;const sceneId=snapshot.scene.id;
  if(gm&&selectingObjects){const hit=orderedObjects(snapshot.objects).reverse().find(o=>!hiddenObjectLayers.includes(o.layer??"prop")&&x>=o.x&&y>=o.y&&x<o.x+o.width&&y<o.y+o.height);if(hit)setObjectSelection(old=>old.includes(hit.id)?old.filter(id=>id!==hit.id):[...old.filter(id=>snapshot.objects.some(o=>o.id===id)),hit.id].slice(0,100));return}
  if(gm&&stamp&&stamp.sceneId===sceneId){if(stamp.scatter){const template=stamp.objects[0];if(!template)return;const capacity=300-snapshot.objects.length;if(capacity<=0){setError("Лимит объектов сцены");return}const placed=scatterObjects(template,x,y,snapshot.scene.width,snapshot.scene.height,snapshot.objects,snapshot.tiles.filter(t=>t.terrain==="wall"),{...stamp.scatter,count:Math.min(capacity,stamp.scatter.count)},crypto.getRandomValues(new Uint32Array(1))[0]!);if(!placed.length){setError("Нет свободных клеток для рассеивания");return}send({type:"object.stamp",sceneId,objects:placed});return}const placed=placeStamp(stamp.objects,x,y,snapshot.scene.width,snapshot.scene.height);if(!placed){setError("Объекты не помещаются на карту");return}if(stamp.objectId){const object=placed[0];if(object)send({type:"object.update",sceneId,objectId:stamp.objectId,object});setStamp(null)}else send({type:"object.stamp",sceneId,objects:placed});return}
  if(measurementKind!=="off"){if(!measureFrom||measureTo){setMeasureFrom({x,y});setMeasureTo(null)}else setMeasureTo({x,y});return}
  if(gm&&mode!=="move"){
   if(mode==="rectangle"){if(!wallStart){setWallStart({x,y});return}send({type:"map.paintRect",sceneId,from:wallStart,to:{x,y},terrain:rectTerrain});setWallStart(null);return}
   if(mode==="wall-line"||mode==="door"){if(!wallStart){setWallStart({x,y});return}send({type:"wall.create",sceneId,wall:{ax:wallStart.x,ay:wallStart.y,bx:x,by:y,door:mode==="door",open:false}});setWallStart(null)}
   else if(mode==="light")send({type:"light.create",sceneId,light:{x,y,radius:lightRadius}});
   else if(mode==="reveal")send({type:"fog.reveal",sceneId,cells:[{x,y}]});
   else send({type:"tile.paint",sceneId,x,y,terrain:mode});
   return;
  }
  const t=snapshot.tokens.find(t=>t.id===selected);if(t)move(t,x,y);
 }
 function pick(t:Token){if(!display&&(gm||t.owner===principal?.id))setSelected(t.id)}
 if(!principal||!snapshot)return <main className="login-shell"><div className="login-brand"><span className="brand-mark" aria-hidden="true">L</span><div><h1>Loreforge <span>VTT</span></h1><p>Ваш мир. Ваш игровой стол.</p></div></div><div className="login"><div className="login-heading"><p className="eyebrow">Вход в кампанию</p><h2>За игровым столом</h2><p className="muted">Войдите по личному ключу или одноразовому приглашению от мастера.</p></div><form className="token-login" onSubmit={e=>{e.preventDefault();void login()}}><label htmlFor="access-token">Ключ доступа</label><input id="access-token" type="password" autoComplete="off" aria-label="Токен доступа" placeholder="Вставьте ключ или приглашение" value={token} onChange={e=>setToken(e.target.value)} required/><button className="primary" disabled={loginBusy}>{loginBusy?"Вход…":"Войти"}</button></form>{token&&!token.startsWith("lfi_")&&error.startsWith("Приглашение принято")&&<button onClick={()=>void navigator.clipboard.writeText(token).catch(()=>setError("Скопируйте токен вручную из поля"))}>Скопировать новый токен</button>}{error&&<p className="login-message" role="alert">{error}</p>}<div className="login-divider"><span>или</span></div><AccountStudio account={account} setAccount={setAccount} access="" connect={connectCredential} disconnect={disconnect}/></div><p className="login-foot">Закрытое игровое пространство · доступ по приглашению</p></main>;
 const roll=snapshot.rolls.at(-1);
 const editor=!!gm&&workspace==="table"&&tableMode==="edit",stack=!!gm&&workspace==="table"&&tableMode==="3d";
 const journalEntries=snapshot.entities.filter(e=>["journal","lore","location","quest","npc"].includes(e.kind));const journal=journalEntries.find(e=>e.id===journalId);
 const selectedToken=snapshot.tokens.find(t=>t.id===selected);
 const mapInspector=gm&&<details className="map-inspector" open={editor||undefined}><summary>Настройки карты и сцены</summary><div className="inspector-content"><ForgeDemoPanel snapshot={snapshot} send={send} onCreated={()=>{setWorkspace("table");setTableMode("3d")}}/><FloorLinks snapshot={snapshot} send={send}/><MapControls snapshot={snapshot} send={send}/>
 {gm&&<MapBackgroundControls snapshot={snapshot} access={access} send={send}/> }{gm&&<MapInterchangePanel snapshot={snapshot} access={access}/>} {gm&&<MapLayerManager key={"layers:"+snapshot.scene.id} snapshot={snapshot} selection={objectSelection} onSelection={setObjectSelection} selecting={selectingObjects} onSelectMode={()=>{const next=!selectingObjects;changeMode("move");setSelectingObjects(next)}} hiddenLayers={hiddenObjectLayers} onHiddenLayers={setHiddenObjectLayers} send={send}/>}{gm&&!editor&&<MapObjects key={snapshot.scene.id} snapshot={snapshot} access={access} send={send} onStamp={next=>{changeMode("move");setStamp(next)}}/>}
 {gm&&<SharedAreas snapshot={snapshot} from={measureFrom} to={measureTo} kind={measurementKind} send={send}/>}
 {gm&&<label><input type="checkbox" checked={freeMove} onChange={e=>setFreeMove(e.target.checked)}/> Перестановка GM (без пути и лимита)</label>}</div></details>;
 const entityName=(id:string)=>snapshot.entities.find(n=>n.id===id)?.name??id;
 return <><header className="app-header"><div className="app-brand"><span className="brand-mark" aria-hidden="true">L</span><h1>Loreforge <span>VTT</span></h1></div><div className="campaign-header"><strong>{campaignName}</strong><small>{gm?"Мастер":display?"Общий экран":"Игрок"} · {principal.id}</small></div><div className="header-status"><span className={connected?"status-dot online":"status-dot"} aria-hidden="true"/><span>{connected?"Онлайн":"Отключено"}</span><small className="revision">rev {snapshot.sequence}</small></div><button onClick={disconnect}>Выйти</button></header>{error&&<p className="error" role="alert">{error}</p>}
 <nav className="workspace-nav" aria-label="Рабочие пространства">{(display?workspaces.filter(w=>w[0]==="table"):workspaces).map(([id,title])=><button key={id} aria-pressed={(display?"table":workspace)===id} onClick={()=>setWorkspace(id)}>{title}</button>)}<button onClick={()=>{const board=document.querySelector<HTMLElement>(".board-scroll");if(board){if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});else if(board.requestFullscreen)void board.requestFullscreen().catch(()=>setError("Полноэкранный режим недоступен"))}else{setWorkspace("table")}}}>Полноэкранная карта</button></nav>
 <main className={display?"layout display":"layout"} data-view={display?"table":workspace} data-table-mode={stack?"3d":editor?"edit":"play"}>{!display&&<aside className="panel roster-panel" data-workspace="table">{editor?<><h2>Библиотека ресурсов</h2><MapObjects expanded inspectorHost={inspectorHost} key={snapshot.scene.id} snapshot={snapshot} access={access} send={send} onStamp={next=>{changeMode("move");setStamp(next)}}/></>:<><h2>Отряд <small>{snapshot.characters.length}</small></h2>{snapshot.characters.map(c=><button key={c.id} className="roster-card" onClick={()=>{const t=snapshot.tokens.find(t=>t.actorId===c.id);if(t)pick(t)}}><span className="roster-avatar">{c.name.slice(0,2).toUpperCase()}</span><span className="roster-info"><strong>{c.name}</strong><small>{c.className} · {c.level} ур.</small><span className="roster-hp"><i style={{width:Math.min(100,c.hp/Math.max(1,c.maxHp)*100)+"%"}}/></span><small>{c.hp} / {c.maxHp} ОЗ · КД {c.armorClass}</small></span></button>)}</>}</aside>}<section className="panel tabletop" data-workspace="table"><div className="table-heading"><div><p className="eyebrow">{editor?"Редактор карты":stack?"3D-структура":"Игровой стол"}</p><h2>{snapshot.scene.name}</h2></div><span className="scene-meta">{snapshot.scene.width} × {snapshot.scene.height} · {snapshot.scene.cellFeet??5} фт/кл.</span>{gm&&workspace==="table"&&<div className="mode-tabs">{([["play","Игровой стол"],["edit","Редактор 2D"],["3d","3D-уровни"]] as const).map(([id,title])=><button key={id} aria-pressed={tableMode===id} onClick={()=>{changeMode("move");setTableMode(id)}}>{title}</button>)}</div>}</div>{stack?<Suspense fallback={<p>Загрузка 3D…</p>}><SceneStack snapshot={snapshot} access={access} send={send}/></Suspense>:<><MapToolbar expanded={editor} snapshot={snapshot} gm={!!gm} display={!!display} mode={mode} setMode={changeMode} send={send} zoom={zoom} setZoom={setZoom} rectTerrain={rectTerrain} setRectTerrain={setRectTerrain}/>
 {!display&&<div className="toolbar measurement-toolbar"><label>Локальный инструмент <select value={measurementKind} onChange={e=>{setStamp(null);setSelectingObjects(false);setMeasurementKind(e.target.value as typeof measurementKind);setMeasureFrom(null);setMeasureTo(null);setWallStart(null)}}><option value="off">Выключен</option><option value="ruler">Линейка</option><option value="circle">Круг</option><option value="square">Прямоугольник</option></select></label>{measurementKind!=="off"&&<><button onClick={()=>{setMeasureFrom(null);setMeasureTo(null)}}>Очистить</button><small>{measureFrom&&measureTo?`${(Math.hypot(measureTo.x-measureFrom.x,measureTo.y-measureFrom.y)*(snapshot.scene.cellFeet??5)).toFixed(1)} фт по прямой · ${Math.max(Math.abs(measureTo.x-measureFrom.x),Math.abs(measureTo.y-measureFrom.y))*(snapshot.scene.cellFeet??5)} фт по клеткам`:"Выберите две клетки"}</small></>}</div>}{editor&&mode==="light"&&<label className="tool-settings">Радиус света <input type="range" min={1} max={20} value={lightRadius} onChange={e=>setLightRadius(Number(e.target.value))}/>{lightRadius} кл.</label>}{wallStart&&<p>Начальная клетка: {wallStart.x},{wallStart.y}. Выберите конец.</p>}
 {gm&&selectingObjects&&<div className="stamp-status" role="status"><span>Выделение объектов · {objectSelection.filter(id=>snapshot.objects.some(o=>o.id===id)).length} выбрано</span><button onClick={()=>setSelectingObjects(false)}>Завершить выбор</button></div>}{gm&&stamp&&stamp.sceneId===snapshot.scene.id&&<div className="stamp-status" role="status"><span>{stamp.scatter?"Рассеивание: до "+stamp.scatter.count+" объектов":stamp.objectId?"Перемещение объекта":"Штамп: "+stamp.objects.length+" объект(ов)"} · выберите клетку на карте</span><button onClick={()=>setStamp(null)}>Завершить расстановку</button></div>}<div className="map-stage">{!editor&&snapshot.combat?.phase==="active"&&<div className="initiative-strip"><strong>Раунд {snapshot.combat.round}</strong>{snapshot.combat.combatants.map(a=>{const t=snapshot.tokens.find(t=>t.id===a.tokenId);return t?<button key={a.tokenId} className={a.tokenId===snapshot.combat?.turnTokenId?"current":""} onClick={()=>pick(t)} title={t.name}><span>{t.name.slice(0,2).toUpperCase()}</span><small>{a.initiative??"—"}</small></button>:null})}</div>}<Board readOnly={display} access={access} stamp={stamp} objectSelection={gm?objectSelection:[]} hiddenObjectLayers={gm?hiddenObjectLayers:[]} selectingObjects={!!gm&&selectingObjects} snapshot={snapshot} selected={selected} gm={gm} canMove={t=>!stamp&&!selectingObjects&&measurementKind==="off"&&!display&&(gm||t.owner===principal.id)} onCell={display?()=>{}:cell} onToken={pick} onMove={move} zoom={zoom} backgroundUrl={backgroundUrl} backgroundTiles={backgroundTiles} measurement={measureFrom&&measureTo&&measurementKind!=="off"?{from:measureFrom,to:measureTo,kind:measurementKind}:undefined}/></div><div className="map-status"><span>{display?"Общий экран":selectedToken?selectedToken.name:"Выберите токен на карте"}</span><small>{wallStart?"Выберите конечную клетку":snapshot.scene.fog?"Туман войны включён":"Туман войны выключен"}</small></div>{editor&&<div className="forge-statusbar"><span><i style={{background:connected?"#79ba97":"#b77a51"}}/> {connected?"Соединение активно":"Нет соединения"}</span><span>{snapshot.tiles.length} тайлов · {snapshot.walls.length} стен · {snapshot.objects.length} объектов</span><span>{mode} · {zoom}%</span><span>rev {snapshot.sequence}</span></div>}</>}{!editor&&!stack&&mapInspector}
 {gm&&!stack&&<details className="token-creation"><summary>Добавить токен</summary><div><h3>Добавить токен</h3><form className="toolbar" onSubmit={e=>{e.preventDefault();send({type:"token.create",sceneId:snapshot.scene.id,token:{name,x:spawnX-1,y:spawnY-1,owner,hidden,...(actorId?{actorId}:{})}});setName("")}}><input aria-label="Имя токена" placeholder="Имя токена" value={name} onChange={e=>setName(e.target.value)} required maxLength={80}/><select aria-label="Владелец" value={owner} onChange={e=>setOwner(e.target.value)}>{playerIds.map(id=><option key={id} value={id}>{id==="player"?"Игрок (общий)":id.replace("player:","")}</option>)}<option value="gm">Мастер</option></select><label><input type="checkbox" checked={hidden} onChange={e=>setHidden(e.target.checked)}/> Скрытый</label><select aria-label="Связанный персонаж" value={actorId} onChange={e=>{setActorId(e.target.value);const c=snapshot.characters.find(c=>c.id===e.target.value);if(c){setName(c.name);setOwner(c.owner)}}}><option value="">Без чарника</option>{snapshot.characters.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><label>X <input aria-label="Клетка X" type="number" min={1} max={snapshot.scene.width} required value={spawnX} onChange={e=>setSpawnX(Number(e.target.value))}/></label><label>Y <input aria-label="Клетка Y" type="number" min={1} max={snapshot.scene.height} required value={spawnY} onChange={e=>setSpawnY(Number(e.target.value))}/></label><button className="primary">Добавить токен</button></form></div></details>}</section>{editor&&<aside className="panel editor-inspector" data-workspace="table"><h2>Инспектор</h2><div ref={setInspectorHost}/>{mapInspector}<div className="scene-summary"><h3>Состояние сцены</h3><span>{snapshot.tiles.length} тайлов · {snapshot.walls.length} стен</span><span>{snapshot.objects.length} объектов · {snapshot.lights.length} источников света</span><small>Правки синхронизируются с сервером сразу. Отмена и повтор — на панели инструментов.</small></div></aside>}
 {!display&&!editor&&!stack&&workspace==="table"&&<aside className="panel forge-journal" data-workspace="table"><div className="journal-heading"><h2>Журнал кампании</h2><button onClick={()=>setWorkspace("world")} title="Открыть редактор мира">↗</button></div><input aria-label="Поиск по журналу" placeholder="Поиск по журналу…" value={journalQuery} onChange={e=>setJournalQuery(e.target.value)}/><div className="journal-tree">{(["journal","lore","location","quest","npc"] as const).map((kind,i)=>{const entries=journalEntries.filter(e=>e.kind===kind&&e.name.toLowerCase().includes(journalQuery.toLowerCase()));return <details key={kind} open={i===0||!!journalQuery}><summary>{["Записи","История мира","Локации","Задания","Персонажи мира"][i]} <small>{entries.length}</small></summary>{entries.map(e=><button key={e.id} aria-pressed={journalId===e.id} onClick={()=>setJournalId(e.id)}>{e.name}</button>)}</details>})}</div>{journal?<article className="journal-entry"><h3>{journal.name}</h3><p>{journal.description}</p></article>:<p className="muted">Выберите запись из журнала.</p>}<div className="journal-heading"><h3>Текущая сцена</h3></div><small>{snapshot.scene.name} · {snapshot.scene.width} × {snapshot.scene.height}</small></aside>}<aside className="session-rail" data-workspace="table character"><section className="panel dice-panel"><h2>Кубики</h2>{!display&&<><div className="toolbar"><label>Количество <input type="number" min={1} max={20} value={count} onChange={e=>setCount(Number(e.target.value))}/></label><label>Модификатор <input type="number" min={-100} max={100} value={modifier} onChange={e=>setModifier(Number(e.target.value))}/></label><label><input type="checkbox" checked={privateRoll} onChange={e=>setPrivateRoll(e.target.checked)}/> Скрытый</label></div><label>Режим D20 <select value={rollMode} onChange={e=>setRollMode(e.target.value as RollMode)}><option value="normal">Обычный</option><option value="advantage">Преимущество</option><option value="disadvantage">Помеха</option></select></label><div className="dice-buttons">{([4,6,8,10,12,20,100] as const).map(sides=><button className={sides===20?"primary":""} key={sides} disabled={rollMode!=="normal"&&sides!==20} onClick={()=>send({type:"dice.roll",sides,count:rollMode==="normal"?count:1,modifier,private:privateRoll,mode:rollMode})}>D{sides}</button>)}</div><PhysicalDice send={send} privateRoll={privateRoll} modifier={modifier}/><DiceMacros macros={snapshot.macros??[]} owner={principal.id} privateRoll={privateRoll} send={send}/></>}
 {roll&&<Suspense fallback={<p>Подготовка броска…</p>}><DicePreview key={roll.id} roll={roll} animate={revealedRoll!==roll.id} onSettled={setRevealedRoll}/></Suspense>}<ol className="rolls">{snapshot.rolls.slice(-12).reverse().map(r=><li key={r.id}>{r.id===roll?.id&&revealedRoll!==r.id?<span>{r.by}: бросок…</span>:<>{r.by}: {r.label?r.label+" · ":""}{r.manual?"ручной · ":""}{r.mode==="advantage"?"преимущество · ":r.mode==="disadvantage"?"помеха · ":""}{r.formula?r.formula+" · ":""}{r.groups?r.groups.map((g,i)=>(g.sign<0?"-":i?"+":"")+g.values.length+"d"+g.sides+" ["+g.values.map((v,i)=>g.keptIndices===undefined||g.keptIndices.includes(i)?String(v):v+" (отброшен)").join(", ")+"]").join(" "):r.values.length+"d"+r.sides+" ["+r.values.join(", ")+"]"} {r.modifier>=0?"+":""}{r.modifier} = <strong>{r.total}</strong>{r.private?" 🔒":""}</>}</li>)}</ol></section>
 <div className="session-panels"><div className="session-tabs" role="group" aria-label="Панели сессии">{([["chat","Чат"],["combat","Бой"],["media","Звук"]] as const).map(([id,title])=><button key={id} aria-pressed={workspace==="all"||sessionPane===id} onClick={()=>{if(workspace==="all")setWorkspace("table");setSessionPane(id)}}>{title}{id==="combat"&&snapshot.combat?.phase==="active"?" · "+snapshot.combat.round:""}</button>)}</div><div className="session-pane" hidden={workspace!=="all"&&sessionPane!=="combat"}><CombatTracker snapshot={snapshot} principal={principal} send={send}/></div><div className="session-pane" hidden={workspace!=="all"&&sessionPane!=="chat"}><SessionChat snapshot={snapshot} principal={principal} send={send}/></div><div className="session-pane" hidden={workspace!=="all"&&sessionPane!=="media"}><MediaStudio key={access} snapshot={snapshot} gm={gm} access={access} send={send}/></div>{gm&&selectedToken&&<TokenEditor token={selectedToken} snapshot={snapshot} playerIds={playerIds} send={send}/>}{gm&&selectedToken&&<section className="panel"><button onClick={()=>{send({type:"token.delete",sceneId:snapshot.scene.id,tokenId:selectedToken.id});setSelected(null)}}>Удалить выбранный токен</button></section>}</div></aside>
 <div className="workspace-slot" data-workspace="settings">{!display&&<AccountStudio account={account} setAccount={setAccount} access={access} connect={connectCredential} disconnect={disconnect}/>}
 {gm&&<PlayerAccess access={access} onChanged={setPlayerIds}/>}
 {gm&&<AccessStudio access={access}/>}{gm&&<CampaignArchivePanel snapshot={snapshot} access={access}/>}
 {gm&&<ExtensionStudio key={access} snapshot={snapshot} access={access} send={send}/>}</div>
 <div className="workspace-slot" data-workspace="character">{!display&&<Characters key={access} snapshot={snapshot} characters={snapshot.characters} principal={principal} playerIds={playerIds} templates={snapshot.templates??[]} send={send}/>}
 {!display&&<Compendium access={access} characters={snapshot.characters} principal={principal} send={send}/>}
 {gm&&<SheetTemplateStudio templates={snapshot.templates??[]} characters={snapshot.characters} send={send}/>}{gm&&<GMToolkit/>}{gm&&<RulesStudio snapshot={snapshot} send={send}/>} {!display&&<RuleRequestPanel key={access} snapshot={snapshot} principal={principal} send={send}/>}</div>
 {!display&&<section className="panel world" data-workspace="world"><h2>Мир и связи</h2>{gm&&<form onSubmit={e=>{e.preventDefault();send({type:"world.create",entity});setEntity({...entity,name:"",description:""})}}><div className="toolbar"><select value={entity.kind} onChange={e=>setEntity({...entity,kind:e.target.value as EntityInput["kind"]})}>{kinds.map(k=><option key={k}>{k}</option>)}</select><input placeholder="Название" required maxLength={120} value={entity.name} onChange={e=>setEntity({...entity,name:e.target.value})}/><select value={entity.visibility} onChange={e=>setEntity({...entity,visibility:e.target.value as EntityInput["visibility"]})}><option value="gm">Тайна GM</option><option value="public">Публичное</option></select><button>Создать</button></div><textarea placeholder="Описание" maxLength={12000} value={entity.description} onChange={e=>setEntity({...entity,description:e.target.value})}/></form>}
 <LoreEditor snapshot={snapshot} gm={gm} send={send}/>
 {gm&&<form className="toolbar" onSubmit={e=>{e.preventDefault();send({type:"world.link",relation:{from,to,label,visibility:"gm"}});setLabel("")}}><select required value={from} onChange={e=>setFrom(e.target.value)}><option value="">От</option>{snapshot.entities.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select><select required value={to} onChange={e=>setTo(e.target.value)}><option value="">К</option>{snapshot.entities.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select><input placeholder="Связь" required maxLength={80} value={label} onChange={e=>setLabel(e.target.value)}/><button>Связать</button></form>}
 <Suspense fallback={<p>Загрузка графа…</p>}><WorldGraph entities={snapshot.entities} relations={snapshot.relations}/></Suspense><ul>{snapshot.relations.map(r=><li key={r.id}>{snapshot.entities.find(e=>e.id===r.from)?.name} → {r.label} → {snapshot.entities.find(e=>e.id===r.to)?.name} {gm&&<button onClick={()=>{if(confirm("Удалить связь?"))send({type:"world.unlink",relationId:r.id})}}>Удалить связь</button>}</li>)}</ul></section>}
 {gm&&<section className="panel" data-workspace="world"><h2>Черновики Codex</h2>{snapshot.drafts.length===0&&snapshot.bundles.length===0&&(snapshot.preparations??[]).length===0&&<p className="muted">Нет черновиков</p>}{(snapshot.preparations??[]).map(d=><article key={d.id}><h3>{d.title}</h3><p>{d.action.type}</p>{d.action.type.startsWith("scene.")&&<p>Утверждение переключит активную сцену. Завершите бой перед переключением.</p>}<details><summary>Полное содержимое предложения</summary><pre>{JSON.stringify(d.action,null,2)}</pre></details><div className="toolbar"><button onClick={()=>{if(confirm("Утвердить изменение кампании?"))send({type:"preparation.approve",proposalId:d.id})}}>Утвердить</button><button onClick={()=>send({type:"preparation.discard",proposalId:d.id})}>Отклонить</button></div></article>)}{snapshot.bundles.map(b=><article key={b.id}><h3>{b.title}</h3><p>{b.nodes.length} сущностей · {b.edges.length} связей</p>{b.nodes.map(n=><details key={n.key}><summary>{n.key}: {n.entity.name} · {n.entity.visibility}{n.sheet?" · чарник":""}</summary><p>{n.entity.description}</p>{n.sheet&&<pre>{JSON.stringify(n.sheet,null,2)}</pre>}</details>)}<ul>{b.edges.map((e,i)=><li key={i}>{e.from.type==="new"?e.from.key:entityName(e.from.id)} → {e.label} → {e.to.type==="new"?e.to.key:entityName(e.to.id)} ({e.visibility})</li>)}</ul><div className="toolbar"><button onClick={()=>send({type:"bundle.approve",bundleId:b.id})}>Утвердить пакет</button><button onClick={()=>send({type:"bundle.discard",bundleId:b.id})}>Отклонить</button></div></article>)}{snapshot.drafts.map(d=><article key={d.id}><small>{d.entity.kind} · {d.entity.visibility} · {d.target?"Изменение":"Создание"}</small>{d.target&&<details><summary>Предыдущая версия: {entityName(d.target.entityId)} · rev {d.target.revision}</summary><p>{snapshot.entities.find(e=>e.id===d.target?.entityId)?.description??"Запись недоступна"}</p>{snapshot.entities.find(e=>e.id===d.target?.entityId)?.revision!==d.target.revision&&<strong>Устаревший черновик — отклоните и запросите новый.</strong>}</details>}<h3>{d.entity.name}</h3><p>{d.entity.description}</p><div className="toolbar"><button disabled={!!d.target&&snapshot.entities.find(e=>e.id===d.target?.entityId)?.revision!==d.target.revision} onClick={()=>send({type:"draft.approve",draftId:d.id})}>Утвердить</button><button onClick={()=>send({type:"draft.discard",draftId:d.id})}>Отклонить</button></div></article>)}</section>}</main></>
}
createRoot(document.getElementById("root")!).render(<App/>);
