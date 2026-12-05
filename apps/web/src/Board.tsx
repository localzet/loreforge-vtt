import {useEffect,useRef,useState} from "react";
import {Application,Graphics} from "pixi.js";
import type {Snapshot,Token} from "@loreforge/contracts";
const W=20,H=14,S=36;
const terrain={stone:0x77716b,grass:0x34563b,water:0x2c5374,wall:0x43332a};
export function Board({snapshot,selected,onCell,onToken}:{snapshot:Snapshot;selected:string|null;onCell:(x:number,y:number)=>void;onToken:(token:Token)=>void}){
 const host=useRef<HTMLDivElement>(null),graphics=useRef<Graphics|null>(null);
 const [ready,setReady]=useState(false),[failed,setFailed]=useState(false);
 useEffect(()=>{
  const app=new Application();let disposed=false;
  void app.init({width:W*S,height:H*S,background:0x292b31,antialias:true,autoDensity:true,resolution:Math.min(devicePixelRatio,2),preference:"webgl"}).then(()=>{
   if(disposed){app.destroy(true,{children:true});return}
   host.current?.appendChild(app.canvas);const g=new Graphics();app.stage.addChild(g);graphics.current=g;setReady(true);
  }).catch(()=>{if(!disposed)setFailed(true)});
  return()=>{disposed=true;if(graphics.current){graphics.current=null;app.destroy(true,{children:true})}};
 },[]);
 useEffect(()=>{
  const g=graphics.current;if(!g||!ready)return;g.clear();
  for(const t of snapshot.tiles)g.rect(t.x*S,t.y*S,S,S).fill(terrain[t.terrain]);
  for(let x=0;x<=W;x++)g.moveTo(x*S,0).lineTo(x*S,H*S);
  for(let y=0;y<=H;y++)g.moveTo(0,y*S).lineTo(W*S,y*S);
  g.stroke({color:0x9ca3af,alpha:.35,width:1});
 },[ready,snapshot.tiles]);
 return <div className="board"><div ref={host} className="canvas" aria-hidden="true"/><div className="cells" aria-label="Игровая карта">
  {Array.from({length:W*H},(_,i)=>{const x=i%W,y=Math.floor(i/W),tile=snapshot.tiles.find(t=>t.x===x&&t.y===y);return <button key={i} aria-label={`Клетка ${x+1}, ${y+1}`} className={failed&&tile?tile.terrain:""} onClick={()=>onCell(x,y)}/>})}
 </div>{snapshot.tokens.map(t=><button key={t.id} title={t.name} aria-label={t.name} className={`token ${t.owner} ${selected===t.id?"selected":""} ${t.hidden?"hidden":""}`} style={{left:`${(t.x+.5)/W*100}%`,top:`${(t.y+.5)/H*100}%`}} onClick={()=>onToken(t)}>{t.name.slice(0,2).toUpperCase()}</button>)}</div>
}
