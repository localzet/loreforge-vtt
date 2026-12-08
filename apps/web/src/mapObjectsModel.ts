import type {MapObject} from "@loreforge/contracts";
export type ObjectInput=Omit<MapObject,"id">;
export type ObjectStamp={sceneId:string;objects:ObjectInput[];objectId?:string;scatter?:{count:number;radius:number;rotate:boolean}};
const ranks={ground:0,prop:1,overlay:2} as const;
export function orderedObjects(objects:MapObject[]){return [...objects].sort((a,b)=>ranks[a.layer??"prop"]-ranks[b.layer??"prop"]||(a.order??0)-(b.order??0))}
export function placeStamp(objects:ObjectInput[],x:number,y:number,width:number,height:number):ObjectInput[]|null{
 if(!objects.length||objects.length>32||!Number.isInteger(x)||!Number.isInteger(y))return null;
 const placed=objects.map(o=>({...o,x:x+o.x,y:y+o.y}));
 return placed.every(o=>o.x>=0&&o.y>=0&&o.x+o.width<=width&&o.y+o.height<=height)?placed:null;
}
export function relativeStamp(object:ObjectInput):ObjectInput{return {...object,x:0,y:0}}
export const presets:Record<ObjectInput["kind"],{name:string;category:string;width:number;height:number}>={
 table:{name:"Стол / Table",category:"Интерьер / Interior",width:2,height:1},chair:{name:"Стул / Chair",category:"Интерьер / Interior",width:1,height:1},
 crate:{name:"Ящик / Crate",category:"Интерьер / Interior",width:1,height:1},tree:{name:"Дерево / Tree",category:"Природа / Nature",width:2,height:2},
 rock:{name:"Камень / Rock",category:"Природа / Nature",width:1,height:1},stairs:{name:"Лестница / Stairs",category:"Архитектура / Architecture",width:1,height:2},
 marker:{name:"Маркер / Marker",category:"Архитектура / Architecture",width:1,height:1}
};
export function preset(kind:ObjectInput["kind"],x=0,y=0):ObjectInput{const p=presets[kind];return {name:p.name,kind,x,y,width:p.width,height:p.height,hidden:false,layer:"prop",order:0,opacity:1}}
export const prefabs=[{name:"Таверна: стол и стулья / Tavern table",objects:[preset("table",1,1),preset("chair",1,0),preset("chair",2,0),preset("chair",1,2),preset("chair",2,2)]},{name:"Лесная группа / Woodland",objects:[preset("tree",0,0),preset("tree",3,1),preset("rock",2,0),preset("rock",1,3)]},{name:"Склад / Storage",objects:[preset("crate",0,0),preset("crate",1,0),preset("crate",0,1)]}];

/** Bounded, repeatable scatter for a seed. Objects keep integer cell footprints.
 * Reject occupied cells on the chosen decorative layer, map edges and walls. */
export function scatterObjects(template:ObjectInput,x:number,y:number,width:number,height:number,occupied:Pick<MapObject,"x"|"y"|"width"|"height"|"layer">[],walls:{x:number;y:number}[],options:{count:number;radius:number;rotate:boolean},seed:number):ObjectInput[]{
 const {count,radius,rotate}=options;if(!Number.isInteger(count)||count<1||count>32||!Number.isInteger(radius)||radius<1||radius>10)return [];
 const candidates:{x:number;y:number}[]=[];for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++)if(dx*dx+dy*dy<=radius*radius&&x+dx>=0&&y+dy>=0&&x+dx<width&&y+dy<height)candidates.push({x:x+dx,y:y+dy});
 let state=seed>>>0;const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296};
 for(let i=candidates.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[candidates[i],candidates[j]]=[candidates[j]!,candidates[i]!]}
 const blocked=new Set(walls.map(c=>c.x+","+c.y));
 for(const o of occupied)if((o.layer??"prop")===(template.layer??"prop"))for(let dy=0;dy<o.height;dy++)for(let dx=0;dx<o.width;dx++)blocked.add((o.x+dx)+","+(o.y+dy));
 const result:ObjectInput[]=[];
 for(const c of candidates){
  const turns=rotate?Math.floor(rand()*4):0,swap=turns%2===1;
  const o:ObjectInput={...template,...c,width:swap?template.height:template.width,height:swap?template.width:template.height,rotation:(((template.rotation??0)+turns*90)%360) as ObjectInput["rotation"]};
  if(o.x+o.width>width||o.y+o.height>height)continue;
  const keys:string[]=[];for(let dy=0;dy<o.height;dy++)for(let dx=0;dx<o.width;dx++)keys.push((o.x+dx)+","+(o.y+dy));
  if(keys.some(k=>blocked.has(k)))continue;keys.forEach(k=>blocked.add(k));result.push(o);if(result.length===count)break;
 }
 return result;
}
