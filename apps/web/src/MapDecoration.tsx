import {useEffect,useState} from "react";
import type {MapObject,Snapshot} from "@loreforge/contracts";
import {orderedObjects} from "./mapObjectsModel";
import {fetchAsset} from "./mapAssetFiles";
const colors={table:"#9a704a",chair:"#b28958",crate:"#996c3b",tree:"#406d42",rock:"#737681",stairs:"#8c8170",marker:"#c2a15b"};
function useAssetUrls(objects:MapObject[],access:string){
 const key=[...new Set(objects.flatMap(o=>o.assetId?[o.assetId]:[]))].sort().join(",");
 const [loaded,setLoaded]=useState<{key:string;access:string;urls:Record<string,string>}|null>(null);
 useEffect(()=>{if(!key||!access)return;const controller=new AbortController(),urls:Record<string,string>={},ids=key.split(",");let next=0;
  const worker=async()=>{while(!controller.signal.aborted&&next<ids.length){const id=ids[next++]!;try{const blob=await fetchAsset(id,access,controller.signal);if(controller.signal.aborted)return;urls[id]=URL.createObjectURL(blob);setLoaded({key,access,urls:{...urls}})}catch{}}};
  void Promise.all(Array.from({length:Math.min(4,ids.length)},worker));
  return()=>{controller.abort();Object.values(urls).forEach(url=>URL.revokeObjectURL(url))};
 },[key,access]);
 return loaded&&loaded.key===key&&loaded.access===access?loaded.urls:{};
}
export function MapDecoration({snapshot,access}:{snapshot:Snapshot;access:string}){
 const urls=useAssetUrls(snapshot.objects??[],access);
 return <svg className="map-decoration" viewBox={`0 0 ${snapshot.scene.width} ${snapshot.scene.height}`} preserveAspectRatio="none" aria-hidden="true">
 {orderedObjects(snapshot.objects??[]).map(o=>{const url=o.assetId?urls[o.assetId]:undefined,alpha=(o.opacity??1)*(o.hidden?.35:1);return <g key={o.id} opacity={alpha} transform={`translate(${o.x+o.width/2} ${o.y+o.height/2}) scale(${o.width} ${o.height})`}><g transform={`rotate(${o.rotation??0}) scale(${o.flipX?-1:1} ${o.flipY?-1:1})`}>
 {url?<image href={url} x={-.5} y={-.5} width={1} height={1} preserveAspectRatio="none"/>:o.kind==="tree"||o.kind==="rock"?<ellipse cx={0} cy={0} rx={.42} ry={.42} fill={colors[o.kind]} stroke="#1b1b1b" strokeWidth=".035"/>:<><rect x={-.42} y={-.42} width={.84} height={.84} fill={colors[o.kind]} stroke="#1b1b1b" strokeWidth=".035"/>{o.kind==="stairs"&&[.2,.4,.6,.8].map(y=><line key={y} x1={-.42} x2={.42} y1={y*.84-.42} y2={y*.84-.42} stroke="#262626" strokeWidth=".035"/>)}</>}
 </g></g>})}
 {snapshot.walls.map(w=><line key={w.id} x1={w.ax} y1={w.ay} x2={w.bx} y2={w.by} stroke={w.door?(w.open?"#70b79c":"#c9a069"):"#201c1a"} strokeWidth={w.open?.06:.14} opacity={w.open?.65:1}/>)}
 </svg>
}
