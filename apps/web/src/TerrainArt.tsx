import {useId,useMemo} from "react";
import type {Snapshot,Tile} from "@loreforge/contracts";
import {terrainMasks,atlasCell,terrainKey} from "./terrainAutotile";
const colors:Record<Tile["terrain"],[string,string,string]>={stone:["#797773","#8d8982","#4c4a47"],grass:["#3b5f40","#799b60","#233b2a"],water:["#2a5777","#6596b0","#173b56"],difficult:["#85673f","#b69a67","#574329"],wall:["#58483b","#81705a","#302820"]};
export function TerrainArt({snapshot,urls,gm}:{snapshot:Snapshot;urls:Record<string,string>;gm:boolean}){
 const prefix=useId(),art=snapshot.scene.terrainArt,tiles=useMemo(()=>terrainMasks(snapshot.tiles),[snapshot.tiles]);
 const atlases=new Map((art?.atlases??[]).map(a=>[a.terrain,urls[a.assetId]]));
 const patterns=Object.keys(colors) as Tile["terrain"][];
 const lit=new Set((snapshot.illuminated??[]).map(c=>terrainKey(c.x,c.y))),{width,height}=snapshot.scene;
 return <g className="terrain-art">
 <defs>{patterns.map(t=>{const [base,highlight,shade]=colors[t],url=atlases.get(t);return <g key={t}>
 <pattern id={prefix+"-"+t} width={1} height={1} patternUnits="userSpaceOnUse"><rect width={1} height={1} fill={base}/>{t==="water"?<path d="M.03 .2Q.25 .08 .5 .2T.97 .2M.02 .69Q.27 .56 .51 .69T.98 .69" fill="none" stroke={highlight} strokeWidth=".035" opacity=".65"/>:t==="grass"?<path d="M.17 .7l.04 -.13 .05 .09 M.72 .36l.04 -.12 .05 .09 M.5 .89l.02 -.1" fill="none" stroke={highlight} strokeWidth=".035" opacity=".7"/>:t==="difficult"?<path d="M.15 .2l.17 -.07 .08 .15 -.13 .11zM.61 .62l.19 -.08 .1 .18 -.16 .12z" fill={highlight} opacity=".6"/>:<path d="M0 .48H1M.28 0v.48M.76 .48V1" fill="none" stroke={shade} strokeWidth=".025" opacity=".65"/>}</pattern>
 {url&&Array.from({length:16},(_,mask)=>{const a=atlasCell(mask);return <symbol key={mask} id={prefix+"-"+t+"-"+mask} viewBox={a.x+" "+a.y+" 1 1"} overflow="hidden"><image href={url} x={0} y={0} width={4} height={4} preserveAspectRatio="none"/></symbol>})}
 </g>})}</defs>
 {tiles.map(t=>{const url=atlases.get(t.terrain),[base,highlight,shade]=colors[t.terrain];return <g key={terrainKey(t.x,t.y)} transform={"translate("+t.x+" "+t.y+")"}>{url?<><rect width={1} height={1} fill={base}/><use href={"#"+prefix+"-"+t.terrain+"-"+t.mask} width={1} height={1}/></>:<><rect width={1} height={1} fill={"url(#"+prefix+"-"+t.terrain+")"}/><path d={(!(t.mask&1)?"M0 .04H1 ":"")+(!(t.mask&2)?"M.96 0V1 ":"")+(!(t.mask&4)?"M0 .96H1 ":"")+(!(t.mask&8)?"M.04 0V1":"")} stroke={shade} strokeWidth=".085" fill="none"/><path d={(!(t.mask&1)?"M.07 .12H.93 ":"")+(!(t.mask&8)?"M.12 .07V.93":"")} stroke={highlight} strokeWidth=".025" fill="none" opacity=".7"/></>}</g>})}
 {(snapshot.illuminated??[]).map(c=><rect key={"light:"+terrainKey(c.x,c.y)} x={c.x} y={c.y} width={1} height={1} fill="#ffc56c" opacity={.16}/>)}
 {gm&&snapshot.scene.lighting==="dark"&&Array.from({length:width*height},(_,i)=>({x:i%width,y:Math.floor(i/width)})).filter(c=>!lit.has(terrainKey(c.x,c.y))).map(c=><rect key={"dark:"+terrainKey(c.x,c.y)} x={c.x} y={c.y} width={1} height={1} fill="#101216" opacity={.45}/>)}
 <path d={Array.from({length:width+1},(_,x)=>"M"+x+" 0V"+height).join(" ")+Array.from({length:height+1},(_,y)=>"M0 "+y+"H"+width).join(" ")} fill="none" stroke="#9ca3af" strokeWidth=".028" opacity=".35"/>
 </g>
}
