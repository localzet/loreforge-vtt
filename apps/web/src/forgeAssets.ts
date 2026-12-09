import type {BuiltinModelKey,MapObject,Tile,SceneMeta} from "@loreforge/contracts";
type Entry={key:BuiltinModelKey;name:string;kind:MapObject["kind"];category:string;width:number;height:number};
export const forgeModels:readonly Entry[]=[
 {key:"chest",name:"Сундук",kind:"crate",category:"Интерьер / Interior",width:1,height:1},
 {key:"barrel",name:"Бочка",kind:"crate",category:"Интерьер / Interior",width:1,height:1},
 {key:"column",name:"Каменная колонна",kind:"marker",category:"Архитектура / Architecture",width:1,height:1},
 {key:"stairs",name:"Каменная лестница",kind:"stairs",category:"Архитектура / Architecture",width:2,height:2},
 {key:"rocks",name:"Обломки камня",kind:"rock",category:"Природа / Nature",width:1,height:1},
 {key:"gate",name:"Решётка",kind:"marker",category:"Архитектура / Architecture",width:2,height:1},
 {key:"trap",name:"Напольная ловушка",kind:"marker",category:"Архитектура / Architecture",width:1,height:1},
 {key:"wood-support",name:"Деревянная опора",kind:"marker",category:"Архитектура / Architecture",width:1,height:1}
];
export const forgeAssetUrl=(path:string)=>import.meta.env.BASE_URL+"forge-assets/"+path;
export const modelSprite=(key:BuiltinModelKey)=>forgeAssetUrl("models/"+key+".svg");
export const terrainTexture=(kind:Tile["terrain"]|"wood")=>forgeAssetUrl("terrain/"+kind+".png");
export function modelObject(key:BuiltinModelKey,x=0,y=0):Omit<MapObject,"id">{
 const entry=forgeModels.find(m=>m.key===key)!;
 return {modelKey:key,name:entry.name,kind:entry.kind,width:entry.width,height:entry.height,x,y,hidden:false,layer:"prop",order:0,opacity:1};
}
export function relatedForgeLevels(scene:SceneMeta,scenes:SceneMeta[]):string[]{
 const match=/^(Forge: .+) · \d\d — /.exec(scene.name);if(!match)return [scene.id];
 const group=scenes.filter(s=>s.name.startsWith(match[1]+" · ")&&/ · \d\d — /.test(s.name)).sort((a,b)=>a.name.localeCompare(b.name)).slice(0,6);
 return group.some(s=>s.id===scene.id)?group.map(s=>s.id):[scene.id];
}
