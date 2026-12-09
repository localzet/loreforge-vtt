import type {BuiltinModelKey,FloorLink,MapObject,Tile,SceneMeta} from "@loreforge/contracts";
type Entry={key:BuiltinModelKey;name:string;kind:MapObject["kind"];category:string;width:number;height:number;layer?:MapObject["layer"]};
export const forgeModels:readonly Entry[]=[
 {key:"chest",name:"Сундук",kind:"crate",category:"Интерьер / Interior",width:1,height:1},
 {key:"barrel",name:"Бочка",kind:"crate",category:"Интерьер / Interior",width:1,height:1},
 {key:"column",name:"Каменная колонна",kind:"marker",category:"Архитектура / Architecture",width:1,height:1},
 {key:"stairs",name:"Каменная лестница",kind:"stairs",category:"Архитектура / Architecture",width:2,height:2},
 {key:"rocks",name:"Обломки камня",kind:"rock",category:"Природа / Nature",width:1,height:1,layer:"ground"},
 {key:"gate",name:"Решётка",kind:"marker",category:"Архитектура / Architecture",width:2,height:1},
 {key:"trap",name:"Напольная ловушка",kind:"marker",category:"Архитектура / Architecture",width:1,height:1,layer:"ground"},
 {key:"wood-support",name:"Деревянная опора",kind:"marker",category:"Архитектура / Architecture",width:1,height:1},
 {key:"banner",name:"Знамя",kind:"marker",category:"Декор / Decor",width:1,height:2},
 {key:"coin",name:"Монета",kind:"marker",category:"Добыча / Loot",width:1,height:1},
 {key:"dirt",name:"Грунт",kind:"rock",category:"Природа / Nature",width:1,height:1,layer:"ground"},
 {key:"floor-detail",name:"Декоративная плитка",kind:"marker",category:"Поверхности / Surfaces",width:1,height:1,layer:"ground"},
 {key:"floor",name:"Каменная плита",kind:"marker",category:"Поверхности / Surfaces",width:1,height:1,layer:"ground"},
 {key:"shield-rectangle",name:"Прямоугольный щит",kind:"marker",category:"Добыча / Loot",width:1,height:1},
 {key:"shield-round",name:"Круглый щит",kind:"marker",category:"Добыча / Loot",width:1,height:1},
 {key:"stones",name:"Каменная осыпь",kind:"rock",category:"Природа / Nature",width:1,height:1,layer:"ground"},
 {key:"wall-half",name:"Низкая каменная стена",kind:"marker",category:"Архитектура / Architecture",width:1,height:1},
 {key:"wall-narrow",name:"Узкая каменная стена",kind:"marker",category:"Архитектура / Architecture",width:1,height:1},
 {key:"wall-opening",name:"Проём в стене",kind:"marker",category:"Архитектура / Architecture",width:1,height:1},
 {key:"wall",name:"Каменный блок",kind:"marker",category:"Архитектура / Architecture",width:1,height:1},
 {key:"weapon-spear",name:"Копьё",kind:"marker",category:"Оружие / Weapons",width:1,height:2},
 {key:"weapon-sword",name:"Меч",kind:"marker",category:"Оружие / Weapons",width:1,height:1},
 {key:"wood-structure",name:"Деревянная конструкция",kind:"marker",category:"Архитектура / Architecture",width:1,height:1}
];
export const forgeAssetUrl=(path:string)=>import.meta.env.BASE_URL+"forge-assets/"+path;
export const modelSprite=(key:BuiltinModelKey)=>forgeAssetUrl("models/"+key+".svg");
export const terrainTexture=(kind:Tile["terrain"]|"wood")=>forgeAssetUrl("terrain/"+kind+".png");
export function modelObject(key:BuiltinModelKey,x=0,y=0):Omit<MapObject,"id">{
 const entry=forgeModels.find(m=>m.key===key)!;
 return {modelKey:key,name:entry.name,kind:entry.kind,width:entry.width,height:entry.height,x,y,hidden:false,layer:entry.layer??"prop",order:0,opacity:1};
}
export function relatedForgeLevels(scene:SceneMeta,scenes:SceneMeta[],links:FloorLink[]=[]):string[]{
 const match=/^(Forge: .+) · \d\d — /.exec(scene.name);
 const group=match?scenes.filter(s=>s.name.startsWith(match[1]+" · ")&&/ · \d\d — /.test(s.name)).sort((a,b)=>a.name.localeCompare(b.name)).map(s=>s.id):[scene.id];
 const valid=new Set(scenes.map(s=>s.id));
 const linked=links.filter(l=>l.from.sceneId===scene.id||l.to.sceneId===scene.id).map(l=>l.from.sceneId===scene.id?l.to.sceneId:l.from.sceneId).filter(id=>valid.has(id));
 return [...new Set([scene.id,...linked,...group])].slice(0,6);
}
