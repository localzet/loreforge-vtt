import {z} from "zod";
import {createHash,randomUUID} from "node:crypto";
import {id,floorLinkSchema,mapFileSchema,tokenInput,sheetInput,entityInput,relationInput,ruleInput,ownerSchema,parseDiceFormula,sheetTemplateInput,audioTrackInput,audioPlaylistInput,installedExtensionSchema,mapAssetEntrySchema,mapPrefabSchema} from "@loreforge/contracts";
import type {SceneData,Principal} from "@loreforge/contracts";
import {DomainError,empty,validateSheetTemplate} from "./domain.js";
import type {RoomState,Storage} from "./domain.js";
import {imageType,MAX_IMAGE_BYTES,audioType,MAX_AUDIO_BYTES,mapAssetBytes} from "./assets.js";
import type {AssetStore,TileImage} from "./assets.js";
import {validateRule} from "./rule-engine.js";
import {audioDurationMs} from "./audio-duration.js";

export const MAX_ARCHIVE_BYTES=40*1024*1024;
const sha=(b:Buffer)=>createHash("sha256").update(b).digest("hex");
const revision=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER-100);
const tilePack=z.object({width:z.number().int().min(5).max(60),height:z.number().int().min(5).max(60),tiles:z.array(z.object({x:z.number().int().min(0).max(59),y:z.number().int().min(0).max(59),jpeg:z.string().min(4).max(11000)}).strict()).max(3600)}).strict();
const image=z.object({id,mime:z.enum(["image/png","image/jpeg","image/webp"]),base64:z.string().min(4).max(7_000_000),sha256:z.string().regex(/^[0-9a-f]{64}$/),tilePack:tilePack.optional()}).strict();
const audioArchive=z.object({track:audioTrackInput,base64:z.string().min(4).max(Math.ceil(MAX_AUDIO_BYTES/3)*4),sha256:z.string().regex(/^[0-9a-f]{64}$/)}).strict();
const scene=z.object({id,map:mapFileSchema,tokens:z.array(z.object({id,revision,token:tokenInput}).strict()).max(100),background:z.object({id,tiles:z.boolean()}).strict().optional()}).strict();
export const campaignArchiveSchema=z.object({
 format:z.literal("loreforge-campaign"),version:z.literal(1),name:z.string().min(1).max(120),createdAt:z.string().datetime(),
 activeScene:id,scenes:z.array(scene).min(1).max(31),floorLinks:z.array(floorLinkSchema).max(128).default([]),
 characters:z.array(z.object({id,revision,sheet:sheetInput}).strict()).max(500),
 entities:z.array(z.object({id,revision,entity:entityInput}).strict()).max(5000),
 relations:z.array(z.object({id,relation:relationInput}).strict()).max(10000),
 rules:z.array(z.object({id,revision,rule:ruleInput}).strict()).max(200),
 templates:z.array(z.object({id,revision,template:sheetTemplateInput}).strict()).max(50).default([]),
 macros:z.array(z.object({id,owner:ownerSchema,name:z.string().trim().min(1).max(80),formula:z.string().min(1).max(160),private:z.boolean()}).strict()).max(3030),
 images:z.array(image).max(31),mapAssets:z.array(mapAssetEntrySchema).max(256).default([]),mapPrefabs:z.array(mapPrefabSchema).max(64).default([]),audio:z.array(audioArchive).max(32).default([]),audioPlaylists:z.array(z.object({id,revision,playlist:audioPlaylistInput}).strict()).max(32).default([]),extensions:z.array(installedExtensionSchema).max(50).default([])
}).strict();
export type CampaignArchive=z.infer<typeof campaignArchiveSchema>;
const assertGM=(p:Principal)=>{if(p.role!=="gm")throw new DomainError(403,"GM only")};
function bytes(base64:string,mime:string){
 const b=Buffer.from(base64,"base64");
 if(b.toString("base64")!==base64||b.length>MAX_IMAGE_BYTES||imageType(b)!==mime)throw new DomainError(400,"Invalid archive image");
 return b;
}
function audioBytes(entry:z.infer<typeof audioArchive>){
 const b=Buffer.from(entry.base64,"base64");
 if(b.toString("base64")!==entry.base64||b.length!==entry.track.bytes||b.length>MAX_AUDIO_BYTES||audioType(b)!==entry.track.mime||sha(b)!==entry.sha256)throw new DomainError(400,"Invalid archive audio or checksum");
 return b;
}
function unique<T extends {id:string}>(rows:T[],what:string){
 if(new Set(rows.map(r=>r.id)).size!==rows.length)throw new DomainError(400,"Duplicate "+what);
 return new Map(rows.map(r=>[r.id,r]));
}
/** Validate all references and binary data before creating any assets. */
export function validateArchive(raw:unknown){
 const a=campaignArchiveSchema.parse(raw);
 const scenes=unique(a.scenes,"scene"),actors=unique(a.characters,"character"),nodes=unique(a.entities,"entity"),images=unique(a.images,"image");
 unique(a.relations,"relation");unique(a.rules,"rule");unique(a.macros,"macro");
 if(new Set(a.extensions.map(e=>e.manifest.key)).size!==a.extensions.length)throw new DomainError(400,"Duplicate extension");
 if(!scenes.has(a.activeScene))throw new DomainError(400,"Active scene missing");
 unique(a.floorLinks,"portal");for(const l of a.floorLinks){if(l.from.sceneId===l.to.sceneId)throw new DomainError(400,"Invalid portal");for(const e of [l.from,l.to]){const m=scenes.get(e.sceneId)?.map;if(!m||e.x>=m.width||e.y>=m.height||m.tiles.some(t=>t.x===e.x&&t.y===e.y&&t.terrain==="wall"))throw new DomainError(400,"Invalid portal endpoint")}}
 for(const r of a.relations)if(!nodes.has(r.relation.from)||!nodes.has(r.relation.to))throw new DomainError(400,"Missing relation endpoint");
 for(const r of a.rules)validateRule(r.rule);
 unique(a.templates,"template");const templates=a.templates.map(t=>({...t.template,id:t.id,revision:t.revision}));for(const c of a.characters)validateSheetTemplate(c.sheet,templates);
 const macroCounts=new Map<string,number>();
 for(const m of a.macros){try{parseDiceFormula(m.formula)}catch{throw new DomainError(400,"Invalid macro formula")}const n=(macroCounts.get(m.owner)??0)+1;if(n>30)throw new DomainError(400,"Macro limit");macroCounts.set(m.owner,n)}
 const used=new Set<string>(),tokens=new Set<string>(),mapAssetIds=new Set(a.mapAssets.map(e=>e.asset.assetId));
 if(mapAssetIds.size!==a.mapAssets.length)throw new DomainError(400,"Duplicate map asset");
 if(new Set(a.mapPrefabs.map(p=>p.id)).size!==a.mapPrefabs.length)throw new DomainError(400,"Duplicate prefab");
 if(a.mapPrefabs.some(p=>p.objects.some(o=>o.assetId&&!mapAssetIds.has(o.assetId))))throw new DomainError(400,"Missing prefab asset");
 for(const s of a.scenes){
  if([...s.map.objects,...(s.map.terrainArt?.atlases??[])].some(o=>o.assetId&&!mapAssetIds.has(o.assetId)))throw new DomainError(400,"Missing map asset");
  for(const t of s.tokens){
   if(tokens.has(t.id))throw new DomainError(400,"Duplicate token");tokens.add(t.id);
   if(t.token.x>=s.map.width||t.token.y>=s.map.height||s.map.tiles.some(x=>x.x===t.token.x&&x.y===t.token.y&&x.terrain==="wall"))throw new DomainError(400,"Invalid token cell");
   if(t.token.actorId&&actors.get(t.token.actorId)?.sheet.owner!==t.token.owner)throw new DomainError(400,"Invalid character link");
  }
  if(s.background){
   const image=images.get(s.background.id);if(!image)throw new DomainError(400,"Missing map image");
   used.add(image.id);
   if(s.background.tiles&&(!image.tilePack||image.tilePack.width!==s.map.width||image.tilePack.height!==s.map.height))throw new DomainError(400,"Invalid map tile dimensions");
  }
 }
 if(used.size!==images.size)throw new DomainError(400,"Unused archive image");
 let total=0;
 for(const i of a.images){
  const b=bytes(i.base64,i.mime);if(sha(b)!==i.sha256)throw new DomainError(400,"Image checksum mismatch");total+=b.length;
  if(i.tilePack){
   const {width,height,tiles}=i.tilePack,keys=new Set<string>();
   if(tiles.length!==width*height)throw new DomainError(400,"Incomplete map tiles");
   for(const t of tiles){const k=t.x+","+t.y,b=Buffer.from(t.jpeg,"base64");if(t.x>=width||t.y>=height||keys.has(k)||b.length>8192||b.toString("base64")!==t.jpeg||imageType(b)!=="image/jpeg")throw new DomainError(400,"Invalid tile");keys.add(k)}
   const packed=JSON.stringify(Object.fromEntries(tiles.map(t=>[t.x+","+t.y,t.jpeg])));if(Buffer.byteLength(packed)>8*1024*1024)throw new DomainError(413,"Map tiles exceed quota");total+=Buffer.byteLength(packed);
  }
  if(total>30*1024*1024)throw new DomainError(413,"Archive images exceed portable archive limit");
 }
 const audioIds=new Set(a.audio.map(e=>e.track.assetId));
 if(audioIds.size!==a.audio.length)throw new DomainError(400,"Duplicate audio asset");
 unique(a.audioPlaylists,"audio playlist");
 if(a.audioPlaylists.some(p=>p.playlist.trackIds.some(id=>!audioIds.has(id))))throw new DomainError(400,"Missing playlist track");
 for(const entry of a.audio){total+=audioBytes(entry).length;if(total>30*1024*1024)throw new DomainError(413,"Archive assets exceed portable archive limit")}
 for(const entry of a.mapAssets){total+=mapAssetBytes(entry).length;if(total>30*1024*1024)throw new DomainError(413,"Archive assets exceed portable archive limit")}
 if(Buffer.byteLength(JSON.stringify(a))>MAX_ARCHIVE_BYTES)throw new DomainError(413,"Archive exceeds portable archive limit");
 return a;
}
export async function exportCampaign(store:Storage,assets:AssetStore|null,p:Principal,name:string):Promise<CampaignArchive>{
 assertGM(p);
 const s=await store.exportState(p),images=new Map<string,CampaignArchive["images"][number]>();
 const scenes:CampaignArchive["scenes"]=[];
 let assetBytes=0;
 for(const data of [s,...s.archives]){
  const m=data.scene,background=m.backgroundId?{id:m.backgroundId,tiles:!!m.backgroundTilesId}:undefined;
  if(background){
   if(!assets)throw new DomainError(409,"Image storage unavailable");
   let image=images.get(background.id);
   if(!image){const f=assets.get(background.id);assetBytes+=f.bytes.length;if(assetBytes>30*1024*1024)throw new DomainError(413,"Archive images exceed limit");image={id:background.id,mime:f.mime as CampaignArchive["images"][number]["mime"],base64:f.bytes.toString("base64"),sha256:sha(f.bytes)};images.set(background.id,image)}
   if(background.tiles&&!image.tilePack){
    if(m.backgroundTilesId!==background.id)throw new DomainError(409,"Image tile reference mismatch");
    const keys=Array.from({length:m.width*m.height},(_,i)=>i%m.width+","+Math.floor(i/m.width)),tiles=assets.getTiles(background.id,keys);
    const pack=keys.map(k=>{const [x,y]=k.split(",").map(Number);return {x:x!,y:y!,jpeg:tiles[k]??""}});
    assetBytes+=Buffer.byteLength(JSON.stringify(pack));if(assetBytes>30*1024*1024)throw new DomainError(413,"Archive images exceed limit");
    image.tilePack={width:m.width,height:m.height,tiles:pack};
   }
  }
  scenes.push({id:m.id,map:{format:"loreforge-map",version:1,name:m.name,width:m.width,height:m.height,cellFeet:m.cellFeet??5,visionRadius:m.visionRadius,movementMode:m.movementMode,visionMode:m.visionMode,lighting:m.lighting,atmosphere:m.atmosphere,terrainMaterials:m.terrainMaterials,terrainArt:m.terrainArt,areas:m.areas?.map(({id,...a})=>a),tiles:data.tiles,walls:data.walls.map(({id,...w})=>w),lights:data.lights.map(({id,...l})=>l),objects:data.objects.map(({id,...o})=>o)},tokens:data.tokens.map(({id,revision,...token})=>({id,revision,token})),...(background?{background}:{})});
 }
 const audio:CampaignArchive["audio"]=[];
 for(const track of s.audioTracks??[]){
  if(!assets)throw new DomainError(409,"Audio storage unavailable");
  const f=assets.getAudio(track.assetId);assetBytes+=f.bytes.length;
  if(assetBytes>30*1024*1024)throw new DomainError(413,"Archive assets exceed portable limit; use cold backup");
  audio.push({track,base64:f.bytes.toString("base64"),sha256:sha(f.bytes)});
 }
 const mapAssets:CampaignArchive["mapAssets"]=[];
 for(const asset of s.mapAssets??[]){if(!assets)throw new DomainError(409,"Map asset storage unavailable");const f=assets.getProp(asset.assetId);assetBytes+=f.bytes.length;if(assetBytes>30*1024*1024)throw new DomainError(413,"Archive assets exceed portable limit; use cold backup");mapAssets.push({asset,base64:f.bytes.toString("base64"),sha256:sha(f.bytes)})}
 return validateArchive({format:"loreforge-campaign",version:1,name,createdAt:new Date().toISOString(),activeScene:s.scene.id,scenes,floorLinks:s.floorLinks??[],characters:s.characters.map(({id,revision,timedConditions:_timed,...sheet})=>({id,revision,sheet})),entities:s.entities.map(({id,revision,...entity})=>({id,revision,entity})),relations:s.relations.map(({id,...relation})=>({id,relation})),rules:s.rules.map(({id,revision,...rule})=>({id,revision,rule})),templates:s.templates.map(({id,revision,...template})=>({id,revision,template})),macros:s.macros,images:[...images.values()],mapAssets,mapPrefabs:s.mapPrefabs??[],audio,audioPlaylists:(s.audioPlaylists??[]).map(({id,revision,...playlist})=>({id,revision,playlist})),extensions:s.extensions??[]});
}
export async function importCampaign(store:Storage,assets:AssetStore|null,p:Principal,raw:unknown){
 assertGM(p);
 const a=validateArchive(raw);
 if((await store.exportState(p)).sequence!==0)throw new DomainError(409,"Destination campaign must be empty");
 if((a.images.length||a.audio.length||a.mapAssets.length)&&!assets)throw new DomainError(409,"Image storage unavailable");
 const imported=new Map<string,string>();
 for(const image of a.images){
  const id=assets!.put(bytes(image.base64,image.mime),image.mime);imported.set(image.id,id);
  if(image.tilePack)assets!.putTiles(id,image.tilePack.width,image.tilePack.height,image.tilePack.tiles);
 }
 // Метаданные импортируемого архива не считаем авторитетными: длительность выводим из самих байтов.
 const audioTracks=a.audio.map(entry=>{
  const {durationMs:_claimed,...track}=entry.track,b=audioBytes(entry),durationMs=audioDurationMs(b,track.mime);
  return {...track,assetId:assets!.putAudio(b,track.mime),...(durationMs!==undefined?{durationMs}:{})};
 });
 const audioIds=new Map(a.audio.map((entry,i)=>[entry.track.assetId,audioTracks[i]!.assetId]));
 const audioPlaylists=a.audioPlaylists.map(({id,revision,playlist})=>({...playlist,id,revision,trackIds:playlist.trackIds.map(id=>audioIds.get(id)!)}));
 const propIds=new Map<string,string>();
 const storedProps=a.mapAssets.length?assets!.putProps(a.mapAssets.map(e=>({bytes:mapAssetBytes(e),mime:e.asset.mime}))):[];
 const mapAssets=a.mapAssets.map((e,i)=>{const assetId=storedProps[i]!;propIds.set(e.asset.assetId,assetId);return {...e.asset,assetId}});
 const scenes:SceneData[]=a.scenes.map(s=>{
  const m=s.map,backgroundId=s.background?imported.get(s.background.id):undefined;
  return {scene:{id:s.id,name:m.name,width:m.width,height:m.height,visionRadius:m.visionRadius,movementMode:m.movementMode,visionMode:m.visionMode,lighting:m.lighting,atmosphere:m.atmosphere,terrainMaterials:m.terrainMaterials,terrainArt:m.terrainArt?{...m.terrainArt,atlases:m.terrainArt.atlases.map(a=>({...a,assetId:propIds.get(a.assetId)!}))}:undefined,areas:m.areas?.map(a=>({...a,id:randomUUID()})),cellFeet:m.cellFeet,fog:true,...(backgroundId?{backgroundId,...(s.background?.tiles?{backgroundTilesId:backgroundId}:{})}:{})},tokens:s.tokens.map(t=>({...t.token,id:t.id,revision:t.revision})),tiles:m.tiles,walls:m.walls.map(w=>({...w,id:randomUUID()})),lights:m.lights.map(l=>({...l,id:randomUUID()})),objects:m.objects.map(o=>({...o,...(o.assetId?{assetId:propIds.get(o.assetId)!}:{}),id:randomUUID()})),explored:[],individualExplored:[],combat:null};
 });
 const current=scenes.find(s=>s.scene.id===a.activeScene)!;
 const state:RoomState={...empty(),...current,archives:scenes.filter(s=>s!==current),floorLinks:a.floorLinks,characters:a.characters.map(c=>({...c.sheet,id:c.id,revision:c.revision})),entities:a.entities.map(e=>({...e.entity,id:e.id,revision:e.revision})),relations:a.relations.map(r=>({...r.relation,id:r.id})),rules:a.rules.map(r=>({...r.rule,id:r.id,revision:r.revision})),templates:a.templates.map(t=>({...t.template,id:t.id,revision:t.revision})),macros:a.macros,mapAssets,mapPrefabs:a.mapPrefabs.map(p=>({...p,objects:p.objects.map(o=>({...o,...(o.assetId?{assetId:propIds.get(o.assetId)!}:{})}))})),audioTracks,audioPlaylists,audioPlayback:null,extensions:a.extensions};
 // State and native graph are committed together; if commit status is uncertain, never
 // delete newly written images that may already be referenced. A failed import can
 // leave inaccessible orphan assets, removable by the operator during maintenance.
 await store.restoreState(p,state);
 return {scenes:scenes.length,characters:a.characters.length,entities:a.entities.length,relations:a.relations.length,rules:a.rules.length};
}
