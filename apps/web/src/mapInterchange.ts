import {mapFileSchema,mapAssetPackSchema} from "@loreforge/contracts";
import type {MapFile,Snapshot} from "@loreforge/contracts";
import {z} from "zod";
const image=z.object({mime:z.enum(["image/png","image/jpeg","image/webp"]),base64:z.string().min(4).max(7_000_000).regex(/^[A-Za-z0-9+/]+={0,2}$/)}).strict();
const portable=z.object({map:mapFileSchema,background:image.optional(),assetPack:mapAssetPackSchema.optional()}).strict().superRefine((f,ctx)=>{const ids=new Set(f.assetPack?.assets.map(e=>e.asset.assetId)??[]);if(ids.size!==(f.assetPack?.assets.length??0)||[...f.map.objects,...(f.map.terrainArt?.atlases??[])].some(o=>o.assetId&&!ids.has(o.assetId)))ctx.addIssue({code:"custom",message:"Missing or duplicate portable map asset"})});
const point=z.object({x:z.number().finite(),y:z.number().finite()});
const uvtt=z.object({format:z.union([z.literal(.2),z.literal(.3)]),resolution:z.object({map_origin:point,map_size:point,pixels_per_grid:z.number().positive()}),line_of_sight:z.array(z.array(point).min(2).max(501)).max(500).default([]),objects_line_of_sight:z.array(z.array(point).min(2).max(501)).max(500).default([]),portals:z.array(z.object({bounds:z.tuple([point,point]),closed:z.boolean()})).max(500).default([]),lights:z.array(z.object({position:point,range:z.number().positive()})).max(100).default([]),image:z.string().min(4).max(7_000_000).regex(/^[A-Za-z0-9+/]+={0,2}$/)});
export type PortableMap=z.infer<typeof portable>;
export function toPortableMap(s:Snapshot):MapFile{
 const m=s.scene;
 return mapFileSchema.parse({format:"loreforge-map",version:1,name:m.name,width:m.width,height:m.height,cellFeet:m.cellFeet??5,visionRadius:m.visionRadius,movementMode:m.movementMode,visionMode:m.visionMode,lighting:m.lighting,atmosphere:m.atmosphere,terrainMaterials:m.terrainMaterials,terrainArt:m.terrainArt,areas:m.areas?.map(({id,...a})=>a),tiles:s.tiles,walls:s.walls.map(({id,...w})=>w),lights:s.lights.map(({id,...l})=>l),objects:(s.objects??[]).map(({id,...o})=>o)});
}
export function parseMapFile(raw:unknown,name:string):{file:PortableMap;warnings:string[]}{
 const direct=portable.safeParse(raw);if(direct.success)return {file:direct.data,warnings:[]};
 const u=uvtt.parse(raw),{map_origin:origin,map_size:size}=u.resolution;
 const width=size.x,height=size.y;
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<5||height<5||width>60||height>60)throw Error("UVTT: поддерживаются целые размеры 5–60 клеток");
 const warnings:string[]=["UVTT 0.2/0.3: цвет, интенсивность, тени и ambient light не переносятся; источники света округляются до клеток. Проверьте двери и геометрию после импорта."];
 const wall=(a:{x:number;y:number},b:{x:number;y:number},door:boolean,open:boolean)=>{
  const ax=a.x-origin.x,ay=a.y-origin.y,bx=b.x-origin.x,by=b.y-origin.y;
  // Do not silently crop an obstruction, because this can expose hidden map areas.
  if([ax,bx].some(x=>x<0||x>width)||[ay,by].some(y=>y<0||y>height))throw Error("UVTT: геометрия выходит за пределы карты");
  return {ax,ay,bx,by,door,open};
 };
 const walls:MapFile["walls"]=[];
 for(const line of [...u.line_of_sight,...u.objects_line_of_sight])for(let i=1;i<line.length;i++){
  if(walls.length>=500)throw Error("UVTT: максимум 500 стен");
  const a=line[i-1]!,b=line[i]!;if(a.x===b.x&&a.y===b.y)continue;walls.push(wall(a,b,false,false));
 }
 for(const p of u.portals)walls.push(wall(p.bounds[0],p.bounds[1],true,!p.closed));
 const lights=u.lights.map(l=>({x:Math.floor(l.position.x-origin.x),y:Math.floor(l.position.y-origin.y),radius:Math.min(20,Math.max(1,Math.round(l.range)))}));
 const mime=u.image.startsWith("iVBOR")?"image/png":u.image.startsWith("UklGR")?"image/webp":u.image.startsWith("/9j/")?"image/jpeg":null;
 if(!mime)throw Error("UVTT: неизвестный формат изображения");
 return {file:portable.parse({map:{format:"loreforge-map",version:1,name:name.slice(0,120)||"Imported map",width,height,cellFeet:5,visionRadius:8,tiles:[],walls,lights,objects:[]},background:{mime,base64:u.image}}),warnings};
}
export function imageFile(data:NonNullable<PortableMap["background"]>){
 const raw=atob(data.base64);if(raw.length>5*1024*1024)throw Error("Фон превышает 5 МБ");
 return new File([Uint8Array.from(raw,c=>c.charCodeAt(0))],"map."+data.mime.split("/")[1],{type:data.mime});
}
export async function encodeImage(blob:Blob):Promise<NonNullable<PortableMap["background"]>>{
 const mime=image.shape.mime.parse(blob.type),bytes=new Uint8Array(await blob.arrayBuffer());let raw="";
 for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return image.parse({mime,base64:btoa(raw)});
}
