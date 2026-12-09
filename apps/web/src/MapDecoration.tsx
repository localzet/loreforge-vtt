import {useEffect,useRef,useState,useId} from "react";
import {AssetUrlPool,type AssetUrlView} from "./assetUrlPool";
import type {Snapshot} from "@loreforge/contracts";
import {orderedObjects} from "./mapObjectsModel";
import {fetchAsset} from "./mapAssetFiles";
import {TerrainArt} from "./TerrainArt";
import {modelSprite} from "./forgeAssets";
import {lightColor,tintMatrix} from "./boardAppearance";
import type {ObjectLayer} from "./MapLayerManager";
const colors={table:"#9a704a",chair:"#b28958",crate:"#996c3b",tree:"#406d42",rock:"#737681",stairs:"#8c8170",marker:"#c2a15b"};
function useAssetUrls(assetIds:string[],access:string){
 const key=[...new Set(assetIds)].sort().join(",");
 const pool=useRef<AssetUrlPool|null>(null);
 const [loaded,setLoaded]=useState<AssetUrlView>({access:"",urls:{}});
 useEffect(()=>{
  const instance=new AssetUrlPool(fetchAsset,b=>URL.createObjectURL(b),u=>URL.revokeObjectURL(u),setLoaded);pool.current=instance;
  return()=>{instance.dispose();pool.current=null};
 },[]);
 useEffect(()=>{pool.current?.reconcile(key?key.split(","):[],access)},[key,access]);
 // In the render before effect cleanup, do not expose old-credential URLs.
 return loaded.access===access?loaded.urls:{};
}
const terrainColors={stone:"#77716b",grass:"#34563b",water:"#2c5374",difficult:"#84633c",wall:"#43332a"};
export function MapDecoration({snapshot,access,fallbackTerrain=false,gm=false,selection=[],hiddenLayers=[]}:{snapshot:Snapshot;access:string;fallbackTerrain?:boolean;gm?:boolean;selection?:string[];hiddenLayers?:ObjectLayer[]}){
 const prefix=useId();
 const objects=orderedObjects(snapshot.objects??[]).filter(o=>!gm||!hiddenLayers.includes(o.layer??"prop"));
 const textured=snapshot.scene.terrainArt?.style==="textured";
 const urls=useAssetUrls([...objects.flatMap(o=>o.assetId?[o.assetId]:[]),...(textured?snapshot.scene.terrainArt!.atlases.map(a=>a.assetId):[])],access),selected=new Set(gm?selection:[]),litCells=new Set((snapshot.illuminated??[]).map(c=>c.x+","+c.y));
 return <svg className="map-decoration" viewBox={`0 0 ${snapshot.scene.width} ${snapshot.scene.height}`} preserveAspectRatio="none" aria-hidden="true">
 <defs>{objects.filter(o=>o.material).map(o=><filter key={o.id} id={prefix+"-"+o.id} colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values={tintMatrix(o.material!.color)}/></filter>)}</defs>
 {textured&&<TerrainArt snapshot={snapshot} urls={urls} gm={gm}/>}
 {fallbackTerrain&&!textured&&<>{snapshot.tiles.map(t=><rect key={`tile:${t.x},${t.y}`} x={t.x} y={t.y} width={1} height={1} fill={snapshot.scene.terrainMaterials?.[t.terrain]?.color??terrainColors[t.terrain]}/>)}{(snapshot.illuminated??[]).map(c=>{const light=lightColor(c,snapshot.lights);return <rect key={`light:${c.x},${c.y}`} x={c.x} y={c.y} width={1} height={1} fill={light.color} opacity={light.opacity}/>})}{gm&&snapshot.scene.lighting==="dark"&&Array.from({length:snapshot.scene.width*snapshot.scene.height},(_,i)=>({x:i%snapshot.scene.width,y:Math.floor(i/snapshot.scene.width)})).filter(c=>!litCells.has(c.x+","+c.y)).map(c=><rect key={`dark:${c.x},${c.y}`} x={c.x} y={c.y} width={1} height={1} fill="#101216" opacity={.45}/>)}</>}
 {objects.map(o=>{const url=o.assetId?urls[o.assetId]:undefined,alpha=(o.opacity??1)*(o.hidden?.35:1);return <g key={o.id} opacity={alpha} transform={`translate(${o.x+o.width/2} ${o.y+o.height/2}) scale(${o.width} ${o.height})`}><g transform={`rotate(${o.rotation??0}) scale(${o.flipX?-1:1} ${o.flipY?-1:1})`} filter={o.material?"url(#"+prefix+"-"+o.id+")":undefined}>
 {url?<image className="map-object-image" href={url} x={-.5} y={-.5} width={1} height={1} preserveAspectRatio="none"/>:o.modelKey?<image className="map-builtin-model" href={modelSprite(o.modelKey)} x={-.5} y={-.5} width={1} height={1} preserveAspectRatio="xMidYMid meet"/>:o.kind==="tree"||o.kind==="rock"?<ellipse cx={0} cy={0} rx={.42} ry={.42} fill={colors[o.kind]} stroke="#1b1b1b" strokeWidth=".035"/>:<><rect x={-.42} y={-.42} width={.84} height={.84} fill={colors[o.kind]} stroke="#1b1b1b" strokeWidth=".035"/>{o.kind==="stairs"&&[.2,.4,.6,.8].map(y=><line key={y} x1={-.42} x2={.42} y1={y*.84-.42} y2={y*.84-.42} stroke="#262626" strokeWidth=".035"/>)}</>}
 </g></g>})}
 {gm&&(snapshot.floorLinks??[]).filter(link=>link.from.sceneId===snapshot.scene.id||link.to.sceneId===snapshot.scene.id).map(link=>{const endpoint=link.from.sceneId===snapshot.scene.id?link.from:link.to;return <g className="floor-link-marker" key={link.id} transform={`translate(${endpoint.x+.5} ${endpoint.y+.5})`}><title>{link.name}</title><circle r=".36" fill="#14535b" fillOpacity=".42" stroke="#9cecf0" strokeWidth=".065" strokeDasharray=".12 .07"/><path d="M-.17 .13H-.07V.04H.03V-.05H.17 M-.13 -.16L0 -.27L.13 -.16" fill="none" stroke="#e0ffff" strokeWidth=".055" strokeLinecap="round" strokeLinejoin="round"/></g>})}
 {objects.filter(o=>selected.has(o.id)).map(o=><rect className="object-selection" key={"selected:"+o.id} x={o.x+.03} y={o.y+.03} width={o.width-.06} height={o.height-.06} fill="#e1b46c22" stroke="#f3d9ac" strokeWidth=".055" strokeDasharray=".16 .08"/>)}
 {snapshot.walls.map(w=><line key={w.id} x1={w.ax} y1={w.ay} x2={w.bx} y2={w.by} stroke={w.door?(w.open?"#70b79c":"#c9a069"):"#201c1a"} strokeWidth={w.open?.06:.14} opacity={w.open?.65:1}/>)}
 </svg>
}
