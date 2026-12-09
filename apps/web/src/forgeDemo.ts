import {mapFileSchema} from "@loreforge/contracts";
import type {MapFile,Tile} from "@loreforge/contracts";
import {modelObject} from "./forgeAssets";
import {preset} from "./mapObjectsModel";
export function demoWorld(name:string):MapFile[]{
 const group="Forge: "+name.trim().slice(0,70),width=22,height=18;
 const floor=(label:string,build:(fill:(x:number,y:number,w:number,h:number,t?:Tile["terrain"])=>void,objects:MapFile["objects"],lights:MapFile["lights"],walls:MapFile["walls"])=>void)=>{
  const cells=new Map<string,Tile>(),objects:MapFile["objects"]=[],lights:MapFile["lights"]=[],walls:MapFile["walls"]=[];
  const fill=(x:number,y:number,w:number,h:number,terrain:Tile["terrain"]="stone")=>{for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)cells.set(xx+","+yy,{x:xx,y:yy,terrain})};
  build(fill,objects,lights,walls);
  const edge=(ax:number,ay:number,bx:number,by:number)=>walls.push({ax,ay,bx,by,door:false,open:false});
  for(const {x,y} of cells.values()){if(!cells.has(x+","+(y-1)))edge(x,y,x+1,y);if(!cells.has((x+1)+","+y))edge(x+1,y,x+1,y+1);if(!cells.has(x+","+(y+1)))edge(x,y+1,x+1,y+1);if(!cells.has((x-1)+","+y))edge(x,y,x,y+1)}
  return mapFileSchema.parse({format:"loreforge-map",version:1,name:group+" · "+label,width,height,cellFeet:5,visionRadius:7,lighting:"ambient",terrainArt:{style:"textured",atlases:[]},tiles:[...cells.values()],walls,lights,objects});
 };
 return [
 floor("01 — Катакомбы",(fill,o,l)=>{fill(1,1,8,7);fill(13,1,8,7);fill(1,11,8,6);fill(13,11,8,6);fill(9,3,4,12);fill(3,8,16,3);fill(3,3,16,2);fill(3,13,16,2);fill(14,12,5,4,"water");fill(15,13,1,2,"stone");o.push(modelObject("stairs",10,8),modelObject("chest",3,2),modelObject("column",5,3),modelObject("column",16,3),modelObject("gate",8,8),modelObject("trap",11,12),modelObject("rocks",2,12),modelObject("barrel",4,12),modelObject("coin",4,2),modelObject("dirt",2,11),modelObject("stones",12,12),modelObject("floor-detail",5,6),modelObject("shield-round",16,3),modelObject("weapon-spear",17,4));l.push({x:2,y:2,radius:5},{x:17,y:2,radius:5},{x:10,y:5,radius:5},{x:10,y:12,radius:5},{x:4,y:14,radius:4},{x:18,y:15,radius:4})}),
 floor("02 — Таверна",(fill,o,l,w)=>{fill(2,2,18,14);fill(0,7,2,4);fill(20,7,2,4);fill(3,3,5,4,"difficult");w.push({ax:8,ay:2,bx:8,by:5,door:false,open:false},{ax:8,ay:5,bx:8,by:6,door:true,open:true},{ax:8,ay:6,bx:8,by:8,door:false,open:false},{ax:2,ay:8,bx:8,by:8,door:false,open:false});o.push(modelObject("stairs",10,8),modelObject("barrel",3,3),modelObject("barrel",4,3),modelObject("chest",6,4),modelObject("wood-support",9,4),modelObject("wood-support",15,4),modelObject("wood-support",9,12),modelObject("wood-support",15,12),modelObject("banner",10,2),modelObject("shield-rectangle",3,5),modelObject("weapon-sword",4,5),modelObject("coin",5,4),modelObject("wood-structure",9,3),modelObject("floor-detail",5,10));for(const [x,y] of [[11,4],[16,5],[4,10],[15,11]] as const){o.push(preset("table",x,y),preset("chair",x,y-1),preset("chair",x+1,y+1))}l.push({x:5,y:5,radius:4},{x:11,y:3,radius:5},{x:18,y:5,radius:5},{x:5,y:14,radius:5},{x:17,y:14,radius:5})}),
 floor("03 — Верхняя галерея",(fill,o,l,w)=>{fill(3,2,16,5);fill(3,7,5,8);fill(14,7,5,8);fill(8,8,6,2);fill(8,13,6,2);fill(10,9,2,4);w.push({ax:8,ay:2,bx:8,by:4,door:false,open:false},{ax:8,ay:4,bx:8,by:5,door:true,open:true},{ax:14,ay:2,bx:14,by:6,door:false,open:false});o.push(modelObject("stairs",10,8),modelObject("chest",4,3),modelObject("barrel",5,3),modelObject("column",4,10),modelObject("column",17,10),modelObject("wood-support",7,5),modelObject("wood-support",15,5),modelObject("banner",10,2),modelObject("shield-round",16,2),modelObject("weapon-spear",16,3),modelObject("wood-structure",9,4),modelObject("floor-detail",10,10),preset("table",15,3),preset("chair",15,4));l.push({x:4,y:3,radius:4},{x:12,y:4,radius:5},{x:17,y:3,radius:4},{x:5,y:12,radius:4},{x:16,y:12,radius:4})})
 ];
}
