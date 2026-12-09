import {useEffect,useRef,useState} from "react";
import type {CSSProperties} from "react";
import {Application,Graphics} from "pixi.js";
import type {Snapshot,Token,Cell} from "@loreforge/contracts";
import {MapDecoration} from "./MapDecoration";
import type {ObjectStamp} from "./mapObjectsModel";
import type {ObjectLayer} from "./MapLayerManager";
const S=36;
const terrain={stone:0x77716b,grass:0x34563b,water:0x2c5374,difficult:0x84633c,wall:0x43332a};
export function Board({snapshot,selected,gm,canMove,onCell,onToken,onMove,zoom=100,backgroundUrl,backgroundTiles={},measurement,readOnly=false,access="",stamp,objectSelection=[],hiddenObjectLayers=[],selectingObjects=false}:{snapshot:Snapshot;selected:string|null;gm:boolean;canMove:(t:Token)=>boolean;onCell:(x:number,y:number)=>void;onToken:(token:Token)=>void;onMove:(t:Token,x:number,y:number)=>void;zoom?:number;backgroundUrl?:string;backgroundTiles?:Record<string,string>;measurement?:{from:Cell;to:Cell;kind:"ruler"|"circle"|"square"};readOnly?:boolean;access?:string;stamp?:ObjectStamp|null;objectSelection?:string[];hiddenObjectLayers?:ObjectLayer[];selectingObjects?:boolean}){
 const {width:W,height:H}=snapshot.scene;
 const host=useRef<HTMLDivElement>(null),board=useRef<HTMLDivElement>(null),graphics=useRef<Graphics|null>(null),renderer=useRef<Application|null>(null),start=useRef<{x:number;y:number}|null>(null);
 const [ready,setReady]=useState(false),[failed,setFailed]=useState(false),[focusCell,setFocusCell]=useState(0);
 useEffect(()=>setFocusCell(0),[snapshot.scene.id]);
 const fog=snapshot.scene.fog&&!gm;
 const m=measurement,dx=m?m.to.x-m.from.x:0,dy=m?m.to.y-m.from.y:0,r=Math.hypot(dx,dy);
 const explored=new Set(snapshot.explored.map(p=>p.x+","+p.y)),visible=new Set(snapshot.visible.map(p=>p.x+","+p.y));
 useEffect(()=>{
  const app=new Application();let disposed=false,g:Graphics|null=null;setReady(false);setFailed(false);
  void app.init({width:W*S,height:H*S,backgroundAlpha:0,antialias:true,autoDensity:true,resolution:Math.min(devicePixelRatio,2,4096/Math.max(W*S,H*S)),autoStart:false,preference:"webgl"}).then(()=>{
   if(disposed){app.destroy(true,{children:true});return}
   host.current?.appendChild(app.canvas);g=new Graphics();app.stage.addChild(g);graphics.current=g;renderer.current=app;app.stop();setReady(true);
  }).catch(()=>{if(!disposed)setFailed(true)});
  return()=>{disposed=true;if(g){if(graphics.current===g){graphics.current=null;renderer.current=null}app.destroy(true,{children:true})}};
 },[W,H]);
 useEffect(()=>{
  const g=graphics.current;if(!g||!ready)return;g.clear();
  if(snapshot.scene.terrainArt?.style==="textured"){renderer.current?.render();return}
  for(const t of snapshot.tiles)g.rect(t.x*S,t.y*S,S,S).fill(terrain[t.terrain]);
  for(const c of snapshot.illuminated??[])g.rect(c.x*S,c.y*S,S,S).fill({color:0xffc56c,alpha:.16});
  if(gm&&snapshot.scene.lighting==="dark"){
   const lit=new Set((snapshot.illuminated??[]).map(c=>c.x+","+c.y));
   for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(!lit.has(x+","+y))g.rect(x*S,y*S,S,S).fill({color:0x101216,alpha:.45});
  }
  for(let x=0;x<=W;x++)g.moveTo(x*S,0).lineTo(x*S,H*S);
  for(let y=0;y<=H;y++)g.moveTo(0,y*S).lineTo(W*S,y*S);
  g.stroke({color:0x9ca3af,alpha:.35,width:1});
  renderer.current?.render();
 },[ready,snapshot.tiles,snapshot.walls,snapshot.lights,snapshot.objects,snapshot.illuminated,snapshot.scene.lighting,snapshot.scene.terrainArt?.style,gm,W,H]);
 return <div className="board-scroll"><div ref={board} className={"board"+(selectingObjects||stamp?" object-editing":"")} onDragOver={e=>{if(gm&&stamp&&e.dataTransfer.types.includes("application/x-loreforge-stamp")){e.preventDefault();e.dataTransfer.dropEffect="copy"}}} onDrop={e=>{if(!gm||!stamp||!e.dataTransfer.types.includes("application/x-loreforge-stamp"))return;e.preventDefault();const r=board.current?.getBoundingClientRect();if(!r)return;const x=Math.floor((e.clientX-r.left)/r.width*W),y=Math.floor((e.clientY-r.top)/r.height*H);if(x>=0&&y>=0&&x<W&&y<H)onCell(x,y)}} style={{aspectRatio:W+"/"+H,"--board-ratio":W/H,width:zoom+"%",maxWidth:zoom<=100?`calc(var(--map-fit-height, 64dvh) * ${W/H} * ${zoom/100})`:undefined} as CSSProperties}>{backgroundUrl&&<img className="map-background" alt="" aria-hidden="true" src={backgroundUrl}/>}{Object.entries(backgroundTiles).map(([k,url])=>{const [x,y]=k.split(",").map(Number);return <img key={k} className="map-tile" alt="" aria-hidden="true" src={url} style={{left:x!/W*100+"%",top:y!/H*100+"%",width:100/W+"%",height:100/H+"%"}}/>})}<div ref={host} className="canvas" aria-hidden="true"/><MapDecoration snapshot={snapshot} access={access} fallbackTerrain={failed} gm={gm} selection={objectSelection} hiddenLayers={hiddenObjectLayers}/>{snapshot.scene.atmosphere&&snapshot.scene.atmosphere.weather!=="none"&&<div aria-hidden="true" className={"board-weather weather-"+snapshot.scene.atmosphere.weather} style={{opacity:snapshot.scene.atmosphere.weather==="mist"?Math.min(.28,snapshot.scene.atmosphere.fogDensity*4):Math.min(.48,snapshot.scene.atmosphere.particleRate/520),backgroundColor:snapshot.scene.atmosphere.weather==="mist"?snapshot.scene.atmosphere.fogColor:undefined}}/>}<div className="cells" style={{gridTemplateColumns:`repeat(${W},1fr)`,gridTemplateRows:`repeat(${H},1fr)`}} role="group" aria-label="Игровая карта">
  {Array.from({length:W*H},(_,i)=>{const x=i%W,y=Math.floor(i/W),k=x+","+y;return <button key={i} data-cell={i} disabled={readOnly} tabIndex={readOnly?-1:i===focusCell?0:-1} onFocus={()=>setFocusCell(i)} onKeyDown={e=>{const delta:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};const step=delta[e.key];if(!step)return;e.preventDefault();const nx=Math.max(0,Math.min(W-1,x+step[0])),ny=Math.max(0,Math.min(H-1,y+step[1]));const next=ny*W+nx;setFocusCell(next);board.current?.querySelector<HTMLButtonElement>(`[data-cell="${next}"]`)?.focus()}} aria-label={`Клетка ${x+1}, ${y+1}`} className={fog&&!explored.has(k)?"fog-hidden":fog&&!visible.has(k)?"fog-memory":""} onClick={()=>onCell(x,y)}/>})}
 </div>{!!snapshot.areaCells?.length&&<svg className="measurement" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">{snapshot.areaCells.flatMap(a=>a.cells.map(c=><rect key={a.id+":"+c.x+","+c.y} x={c.x} y={c.y} width={1} height={1} fill={{amber:"#e1b46c",blue:"#5a9ae8",red:"#e36a63",green:"#64bd8a"}[a.color]} fillOpacity=".23" strokeWidth=".025" stroke={{amber:"#e1b46c",blue:"#5a9ae8",red:"#e36a63",green:"#64bd8a"}[a.color]}/>))}</svg>}{m&&<svg className="measurement" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">{m.kind==="circle"?<circle cx={m.from.x+.5} cy={m.from.y+.5} r={r} fill="#e1b46c33" stroke="#e1b46c" strokeWidth=".08"/>:m.kind==="square"?<rect x={Math.min(m.from.x,m.to.x)} y={Math.min(m.from.y,m.to.y)} width={Math.abs(dx)+1} height={Math.abs(dy)+1} fill="#e1b46c33" stroke="#e1b46c" strokeWidth=".08"/>:<line x1={m.from.x+.5} y1={m.from.y+.5} x2={m.to.x+.5} y2={m.to.y+.5} stroke="#e1b46c" strokeWidth=".1"/>}</svg>}{gm&&<svg className="measurement" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">{(snapshot.floorLinks??[]).flatMap(l=>[l.from,l.to].filter(e=>e.sceneId===snapshot.scene.id).map(e=><g key={l.id}><circle cx={e.x+.5} cy={e.y+.5} r={.37} fill="#b68e3322" stroke="#f4cc84" strokeWidth=".065" strokeDasharray=".13 .07"/><path d={`M${e.x+.32} ${e.y+.5}h.36m-.18 -.18v.36`} stroke="#f4cc84" strokeWidth=".055"/></g>))}</svg>}{snapshot.tokens.map(t=><button key={t.id} title={t.name} aria-label={t.name} disabled={readOnly} className={`token ${t.owner==="gm"?"gm":"player"} ${selected===t.id?"selected":""} ${t.hidden?"hidden":""}`} style={{left:`${(t.x+.5)/W*100}%`,top:`${(t.y+.5)/H*100}%`,width:Math.min(12,94/W)+"%",touchAction:"none"}} onClick={()=>onToken(t)} onPointerDown={e=>{if(!canMove(t))return;start.current={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId);onToken(t)}} onPointerCancel={()=>{start.current=null}} onPointerUp={e=>{const s=start.current;start.current=null;const r=board.current?.getBoundingClientRect();if(!s||!r||Math.hypot(e.clientX-s.x,e.clientY-s.y)<5)return;const x=Math.floor((e.clientX-r.left)/r.width*W),y=Math.floor((e.clientY-r.top)/r.height*H);if(x>=0&&x<W&&y>=0&&y<H)onMove(t,x,y)}}>{t.name.slice(0,2).toUpperCase()}{(()=>{const a=snapshot.characters.find(c=>c.id===t.actorId);return a?<span className="token-health" aria-hidden="true"><i style={{width:Math.min(100,a.hp/Math.max(1,a.maxHp)*100)+"%"}}/></span>:null})()}</button>)}</div></div>
}
