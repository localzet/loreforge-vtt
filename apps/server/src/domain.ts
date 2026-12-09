import {randomUUID,randomInt,createHash} from "node:crypto";
import {validateRule,executeRule} from "./rule-engine.js";
import {generateDungeon} from "./dungeon.js";
import {transformObjects} from "./object-batch.js";
import {applyCharacterRule,resolveAttack} from "./character-rules.js";
import {effectiveConditions,preparationActionSchema,draftBundleInput,defaultVitals,entityInput,draftTargetSchema,parseDiceFormula,evaluateDiceFormula} from "@loreforge/contracts";
import {key,inBounds,findPath,movementCost,visibleCells,knownWall,illuminatedCells,darkVisibleCells,areaCells} from "@loreforge/geometry";
import type {Principal,Snapshot,Command,Receipt,EntityInput,Draft,Entity,Relation,SceneData,SceneMeta,Cell,Combat,DraftBundle,DraftBundleInput,DraftTarget,PreparationAction,PreparationDraft,SheetInput,SheetTemplate,ActionCost,CombatCostRef,Combatant} from "@loreforge/contracts";
export class DomainError extends Error {constructor(public readonly status:number,message:string){super(message)}}
const assertGM=(p:Principal)=>{if(p.role!=="gm")throw new DomainError(403,"GM only")};
const initialScene:SceneMeta={id:"00000000-0000-4000-8000-000000000001",name:"Первая сцена",width:20,height:14,fog:false,visionRadius:8};
const fresh=(scene:SceneMeta):SceneData=>({scene,combat:null,tokens:[],tiles:[],walls:[],lights:[],objects:[],explored:[],individualExplored:[]});
type MapHistory=Pick<SceneData,"scene"|"tiles"|"walls"|"lights"|"objects"|"explored"|"individualExplored">;
export type RoomState=Omit<Snapshot,"scenes"|"visible"|"illuminated"|"areaCells"|"requestableRules">&Pick<SceneData,"individualExplored">&{archives:SceneData[];history:MapHistory[];redo:MapHistory[]};
export const empty=():RoomState=>({sequence:0,audioPlaylists:[],ruleRequests:[],mapPrefabs:[],mapAssets:[],...fresh({...initialScene}),characters:[],rolls:[],macros:[],rules:[],templates:[],chat:[],entities:[],relations:[],drafts:[],bundles:[],preparations:[],archives:[],history:[],redo:[]});
export function normalizeState(raw:unknown):RoomState{
 const s=raw as Partial<RoomState>;return {...empty(),...s,scene:s.scene??{...initialScene},characters:s.characters??[],entities:(s.entities??[]).map(e=>({...e,revision:e.revision??0})),walls:s.walls??[],lights:s.lights??[],objects:s.objects??[],explored:s.explored??[],individualExplored:s.individualExplored??[],combat:s.combat??null,bundles:s.bundles??[],preparations:s.preparations??[],chat:s.chat??[],macros:s.macros??[],rules:s.rules??[],templates:s.templates??[],archives:(s.archives??[]).map(a=>({...a,combat:a.combat??null,objects:a.objects??[],individualExplored:a.individualExplored??[]})),history:(s.history??[]).map(h=>({...h,objects:h.objects??[],individualExplored:h.individualExplored??[]})),redo:(s.redo??[]).map(h=>({...h,objects:h.objects??[],individualExplored:h.individualExplored??[]}))};
}
const current=(s:RoomState):SceneData=>({scene:s.scene,combat:s.combat,tokens:s.tokens,tiles:s.tiles,walls:s.walls,lights:s.lights,objects:s.objects,explored:s.explored,individualExplored:s.individualExplored??[]});
const mapState=(s:RoomState):MapHistory=>structuredClone({scene:s.scene,tiles:s.tiles,walls:s.walls,lights:s.lights,objects:s.objects,explored:s.explored,individualExplored:s.individualExplored??[]});
const remember=(s:RoomState)=>{s.history.push(mapState(s));s.history=s.history.slice(-25);s.redo=[]};
const assertCell=(s:RoomState,p:Cell)=>{if(!inBounds(s.scene,p))throw new DomainError(400,"Cell outside scene")};
const blocked=(s:RoomState,p:Cell)=>s.tiles.some(t=>t.x===p.x&&t.y===p.y&&t.terrain==="wall");
const lit=(s:RoomState)=>illuminatedCells(s.scene,s.lights,s.tiles,s.walls);
const vision=(s:RoomState,light=s.scene.lighting==="dark"?lit(s):[],p?:Principal)=>darkVisibleCells(s.scene,s.tokens.filter(t=>t.owner!=="gm"&&!t.hidden&&(s.scene.visionMode!=="individual"||p?.role!=="player"||t.owner===p.id)),s.tiles,s.walls,light);
const memorySize=(s:RoomState)=>Math.ceil(s.scene.width*s.scene.height/8);
function memoryBits(s:RoomState,encoded?:string){
 const b=Buffer.from(encoded??"","base64");return b.length===memorySize(s)?b:Buffer.alloc(memorySize(s));
}
function exploredFor(s:RoomState,p?:Principal){
 if(s.scene.visionMode!=="individual")return s.explored;
 const found=new Map(s.explored.map(cell=>[key(cell),cell]));
 // The shared display receives the party union; each player only their memory.
 const memories=(s.individualExplored??[]).filter(m=>p?.role!=="player"||m.owner===p.id);
 const union=Buffer.alloc(memorySize(s));
 for(const m of memories){const bits=memoryBits(s,m.bits);for(let i=0;i<union.length;i++)union[i]=union[i]!|bits[i]!}
 for(let i=0;i<s.scene.width*s.scene.height;i++)if(union[i>>3]!&(1<<(i&7))){
  const cell={x:i%s.scene.width,y:Math.floor(i/s.scene.width)};found.set(key(cell),cell);
 }
 return [...found.values()];
}
function explore(s:RoomState){
 if(!s.scene.fog)return;
 if(s.scene.visionMode!=="individual"){
  const found=new Map(s.explored.map(p=>[key(p),p]));for(const p of vision(s))found.set(key(p),p);s.explored=[...found.values()];return;
 }
 const previous=new Map((s.individualExplored??[]).map(m=>[m.owner,m.bits]));
 const owners=[...new Set(s.tokens.filter(t=>t.owner!=="gm").map(t=>t.owner))];
 const light=s.scene.lighting==="dark"?lit(s):[];
 // Bound memory to current token owners; remove it when their last token leaves.
 s.individualExplored=owners.map(owner=>{
  const bits=memoryBits(s,previous.get(owner));
  for(const cell of vision(s,light,{role:"player",id:owner})){
   const i=cell.y*s.scene.width+cell.x;bits[i>>3]=bits[i>>3]!|(1<<(i&7));
  }
  return {owner,bits:bits.toString("base64")};
 });
}
function advanceTimedConditions(s:RoomState,combatId:string,end=false){
 for(const actor of s.characters){
  const effects=actor.timedConditions;
  if(!effects?.some(e=>e.combatId===combatId))continue;
  actor.timedConditions=effects.flatMap(e=>e.combatId!==combatId?[e]:end||e.remainingRounds<=1?[]:[{...e,remainingRounds:e.remainingRounds-1}]);
  actor.revision++;
 }
}
function activate(s:RoomState,target:SceneData){s.ruleRequests=[];if(s.combat)advanceTimedConditions(s,s.combat.id,true);s.archives=s.archives.filter(a=>a.scene.id!==target.scene.id);s.archives.push(current(s));Object.assign(s,target,{individualExplored:target.individualExplored??[],history:[],redo:[]})}

export const commandHash=(c:Command)=>createHash("sha256").update(JSON.stringify(c)).digest("hex");
export function project(s:RoomState,p:Principal):Snapshot{
 const {archives,history:_history,redo:_redo,individualExplored:_memory,...view}=s;
 const light=lit(s);
 const areas=(s.scene.areas??[]).map(a=>({id:a.id,name:a.name,color:a.color,cells:areaCells(s.scene,a),hidden:a.hidden}));
 if(p.role==="gm")return {...view,explored:exploredFor(s),scenes:[view.scene,...archives.map(a=>a.scene)],visible:[],illuminated:light,areaCells:areas.map(({hidden,...a})=>a)};
 const entities=s.entities.filter(e=>e.visibility==="public"),knownEntities=new Set(entities.map(e=>e.id));
 const characters=p.role==="player"?s.characters.filter(c=>c.owner===p.id):[],ownActors=new Set(characters.map(c=>c.id));
 const visible=s.scene.fog?vision(s,light,p):[],visibleKeys=new Set(visible.map(key)),explored=[...new Map([...exploredFor(s,p),...visible].map(cell=>[key(cell),cell])).values()],exploredKeys=new Set(explored.map(key));
 const tokens=s.tokens.filter(t=>!t.hidden&&(!s.scene.fog||visibleKeys.has(key(t)))).map(t=>{const {actorId,...safe}=t;return actorId&&ownActors.has(actorId)?{...safe,actorId}:safe});
 const tokenIds=new Set(tokens.map(t=>t.id));
 const combat=s.combat?{...s.combat,turnTokenId:s.combat.turnTokenId&&tokenIds.has(s.combat.turnTokenId)?s.combat.turnTokenId:null,combatants:s.combat.combatants.filter(a=>tokenIds.has(a.tokenId)).map(a=>{if(p.role==="player"&&s.tokens.some(t=>t.id===a.tokenId&&t.owner===p.id))return a;const {movementBase:_base,movementRemaining:_remaining,economy:_economy,economyRevision:_revision,...safe}=a;return safe})}:null;
 const {areas:_secretAreas,terrainArt,terrainMaterials,...safeScene}=s.scene;
 const projectedTiles=s.scene.fog?s.tiles.filter(t=>exploredKeys.has(key(t))):s.tiles;
 const knownTerrain=new Set(projectedTiles.map(t=>t.terrain));
 const publicArt=terrainArt?{style:terrainArt.style,atlases:terrainArt.style==="textured"?terrainArt.atlases.filter(a=>knownTerrain.has(a.terrain)):[]}:undefined;
 const publicMaterials=terrainMaterials?Object.fromEntries(Object.entries(terrainMaterials).filter(([kind])=>projectedTiles.some(t=>t.terrain===kind))):undefined;
 const scene={...safeScene,terrainMaterials:publicMaterials,...(publicArt?{terrainArt:publicArt}:{}),...(s.scene.fog?{backgroundId:undefined}:{})};
 const areaViews=areas.filter(a=>!a.hidden).map(({hidden,cells,...a})=>({...a,cells:s.scene.fog?cells.filter(c=>visibleKeys.has(key(c))):cells})).filter(a=>a.cells.length);
 const activeAudio=new Set([s.audioPlayback?.assetId,s.audioChannels?.ambience?.assetId,s.audioChannels?.effects?.assetId]);
 const playback=s.audioPlayback?(({playlist:_playlist,...safe})=>safe)(s.audioPlayback):s.audioPlayback;
 return {...view,floorLinks:[],audioPlaylists:[],audioPlayback:playback,requestableRules:p.role==="player"?s.rules.filter(r=>r.playerRequestable&&characters.some(c=>c.ruleset===r.edition)).map(({id,revision,name,edition})=>({id,revision,name,edition})):[],ruleRequests:p.role==="player"?(s.ruleRequests??[]).filter(r=>r.by===p.id&&ownActors.has(r.actorId)):[],mapPrefabs:[],mapAssets:[],extensions:[],audioTracks:(s.audioTracks??[]).filter(t=>activeAudio.has(t.assetId)),scene,combat,scenes:[scene],explored,visible,illuminated:s.scene.fog?light.filter(c=>visibleKeys.has(key(c))):light,areaCells:areaViews,characters,tokens,tiles:projectedTiles,walls:s.scene.fog?s.walls.filter(w=>knownWall(w,exploredKeys)):s.walls,lights:s.scene.fog?s.lights.filter(l=>visibleKeys.has(key(l))):s.lights,objects:s.objects.filter(o=>!o.hidden&&(!s.scene.fog||Array.from({length:o.width*o.height},(_,i)=>({x:o.x+i%o.width,y:o.y+Math.floor(i/o.width)})).every(c=>exploredKeys.has(key(c))))),rolls:s.rolls.filter(r=>!r.private||r.by===p.id),macros:s.macros.filter(m=>p.role==="player"&&m.owner===p.id),rules:[],templates:s.templates.filter(t=>characters.some(c=>c.templateId===t.id)),chat:s.chat.filter(m=>!m.private||m.by===p.id),entities,relations:s.relations.filter(r=>r.visibility==="public"&&knownEntities.has(r.from)&&knownEntities.has(r.to)),drafts:[],bundles:[],preparations:[]};
}
/** A saved cost is charged only if its source participates in the active combat.
 * The explicitly selected token disambiguates multiple tokens linked to an actor. */
function chargeCombatCost(s:RoomState,actorId:string,kind:ActionCost|undefined,ref:CombatCostRef|undefined){
 const combat=s.combat;
 const linked=combat?.phase==="active"?combat.combatants.filter(a=>s.tokens.some(t=>t.id===a.tokenId&&t.actorId===actorId)):[];
 if(!kind||!linked.length){
  if(ref)throw new DomainError(409,"Combat cost no longer applicable");
  return;
 }
 if(!ref||!combat||ref.sceneId!==s.scene.id||ref.combatId!==combat.id||ref.round!==combat.round)throw new DomainError(409,"Combat cost context changed");
 const entry=linked.find(a=>a.tokenId===ref.tokenId);
 if(!entry)throw new DomainError(403,"Combat cost token does not represent source");
 if((entry.economyRevision??0)!==ref.economyRevision)throw new DomainError(409,"Action economy changed");
 if(kind!=="reaction"&&combat.turnTokenId!==entry.tokenId)throw new DomainError(409,"Not source turn");
 const economy=entry.economy??{action:1,bonus:1,reaction:1};
 if(economy[kind]<1)throw new DomainError(409,"Action unavailable");
 entry.economy={...economy,[kind]:economy[kind]-1};entry.economyRevision=(entry.economyRevision??0)+1;
}
function movementSpeed(s:RoomState,entry:Combatant){
 const token=s.tokens.find(t=>t.id===entry.tokenId),actor=s.characters.find(a=>a.id===token?.actorId);
 if(actor&&(actor.hp===0||actor.vitals?.dead||effectiveConditions(actor).some(x=>["grappled","restrained","incapacitated","paralyzed","petrified","stunned","unconscious"].includes(x))))return 0;
 return actor?.speed??30;
}
function resetMovement(s:RoomState,entry:Combatant){
 entry.movementBase=movementSpeed(s,entry);entry.movementRemaining=entry.movementBase;
}
function movementEntry(s:RoomState,p:Principal,ref:CombatCostRef){
 const c=s.combat;
 if(!c||!c.enforceMovement||c.phase!=="active"||ref.sceneId!==s.scene.id||ref.combatId!==c.id||ref.round!==c.round)throw new DomainError(409,"Movement context changed");
 const entry=c.combatants.find(a=>a.tokenId===ref.tokenId),token=s.tokens.find(t=>t.id===ref.tokenId);
 if(!entry||!token||(p.role!=="gm"&&(token.owner!==p.id||token.hidden)))throw new DomainError(403,"Combatant unavailable");
 if(c.turnTokenId!==entry.tokenId)throw new DomainError(409,"Not your turn");
 if((entry.economyRevision??0)!==ref.economyRevision)throw new DomainError(409,"Action economy changed");
 if(movementSpeed(s,entry)<=0)throw new DomainError(409,"Movement unavailable");
 return entry;
}
function assertObjectAssets(s:RoomState,objects:{assetId?:string}[]){
 const ids=new Set((s.mapAssets??[]).map(a=>a.assetId));if(objects.some(o=>o.assetId&&!ids.has(o.assetId)))throw new DomainError(400,"Unknown map asset");
}
export function applyCommand(s:RoomState,p:Principal,c:Command):string|undefined{
 if(p.role==="display")throw new DomainError(403,"Display is read only");
 let resourceId:string|undefined;
 if("sceneId" in c&&c.type!=="scene.activate"&&c.sceneId&&c.sceneId!==s.scene.id)throw new DomainError(409,"Scene changed");
   const getCombat=(id:string):Combat=>{if(!s.combat||s.combat.id!==id)throw new DomainError(409,"Combat changed");return s.combat};
   switch(c.type){
    case "extension.install":{
     assertGM(p);const pack=c.pack;
     if((s.extensions??[]).some(e=>e.manifest.key===pack.manifest.key))throw new DomainError(409,"Extension already installed; detach before importing a new version");
     if((s.extensions??[]).length>=50||s.rules.length+pack.rules.length>200||s.templates.length+pack.templates.length>50)throw new DomainError(409,"Extension exceeds campaign limits");
     if(Buffer.byteLength(JSON.stringify(pack))>256*1024)throw new DomainError(413,"Extension exceeds 256 KiB");
     for(const rule of pack.rules)validateRule(rule);
     const rules=pack.rules.map(r=>({...r,id:randomUUID(),revision:0})),templates=pack.templates.map(t=>({...t,id:randomUUID(),revision:0}));
     s.rules.push(...rules);s.templates.push(...templates);
     s.extensions=[...(s.extensions??[]),{manifest:pack.manifest,installedAt:new Date().toISOString(),ruleIds:rules.map(r=>r.id),templateIds:templates.map(t=>t.id)}];
     break;
    }
    case "extension.detach":
     assertGM(p);if(!s.extensions?.some(e=>e.manifest.key===c.key))throw new DomainError(404,"Extension unavailable");
     // Detach only the manifest. Existing rules/templates are retained to avoid deleting campaign data.
     s.extensions=s.extensions.filter(e=>e.manifest.key!==c.key);break;
    case "media.add":
     assertGM(p);if((s.audioTracks??[]).length>=32)throw new DomainError(409,"Track limit");
     if(s.audioTracks?.some(t=>t.assetId===c.track.assetId))throw new DomainError(409,"Audio already registered");
     s.audioTracks=[...(s.audioTracks??[]),c.track];resourceId=c.track.assetId;break;
    case "media.rename":
    case "media.remove":{
     assertGM(p);
     const track=s.audioTracks?.find(t=>t.assetId===c.assetId);
     if(!track)throw new DomainError(404,"Track unavailable");
     if(c.type==="media.rename"){track.name=c.name;resourceId=track.assetId;break}
     // Stop the active generation in the same transaction as removing the track.
     if(s.audioPlayback?.assetId===c.assetId)s.audioPlayback=null;
     for(const channel of ["ambience","effects"] as const)if(s.audioChannels?.[channel]?.assetId===c.assetId)delete s.audioChannels[channel];
     s.audioTracks=s.audioTracks!.filter(t=>t.assetId!==c.assetId);
     // Не оставляем ссылки на удалённые файлы. Изменённый плейлист
     // отсоединяется от текущего воспроизведения, но другой трек не останавливаем.
     s.audioPlaylists=(s.audioPlaylists??[]).flatMap(list=>{
      if(!list.trackIds.includes(c.assetId))return [list];
      if(s.audioPlayback?.playlist?.id===list.id)delete s.audioPlayback.playlist;
      const trackIds=list.trackIds.filter(id=>id!==c.assetId);
      return trackIds.length?[{...list,trackIds,revision:list.revision+1}]:[];
     });
     resourceId=c.assetId;break;
    }
    case "media.playlist.save":{
     assertGM(p);
     const lists=s.audioPlaylists??(s.audioPlaylists=[]),old=c.playlistId?lists.find(l=>l.id===c.playlistId):undefined;
     if(c.playlistId&&(!old||old.revision!==c.revision))throw new DomainError(409,"Stale playlist revision");
     if(!old&&lists.length>=32)throw new DomainError(409,"Playlist limit");
     if(c.playlist.trackIds.some(id=>!s.audioTracks?.some(t=>t.assetId===id)))throw new DomainError(400,"Unknown playlist track");
     resourceId=old?.id??randomUUID();
     const saved={...c.playlist,id:resourceId,revision:old?old.revision+1:0};
     if(old){lists[lists.indexOf(old)]=saved;if(s.audioPlayback?.playlist?.id===old.id)delete s.audioPlayback.playlist}else lists.push(saved);
     break;
    }
    case "media.playlist.delete":{
     assertGM(p);const list=s.audioPlaylists?.find(l=>l.id===c.playlistId&&l.revision===c.revision);
     if(!list)throw new DomainError(409,"Stale playlist revision");
     if(s.audioPlayback?.playlist?.id===list.id)delete s.audioPlayback.playlist;
     s.audioPlaylists=s.audioPlaylists!.filter(l=>l.id!==list.id);break;
    }
    case "media.playlist.start":{
     assertGM(p);const list=s.audioPlaylists?.find(l=>l.id===c.playlistId&&l.revision===c.revision),assetId=list?.trackIds[c.index];
     if(!list||!assetId||!s.audioTracks?.some(t=>t.assetId===assetId))throw new DomainError(409,"Playlist changed");
     if(c.auto&&list.trackIds.some(id=>!s.audioTracks?.find(t=>t.assetId===id)?.durationMs))throw new DomainError(409,"Automatic playlist requires verified durations");
     resourceId=randomUUID();s.audioPlayback={assetId,startedAt:Date.now(),positionMs:0,paused:false,loop:false,generation:resourceId,playlist:{id:list.id,revision:list.revision,index:c.index,...(c.auto?{auto:true}:{})}};break;
    }
    case "media.playlist.advance":{
     assertGM(p);const playback=s.audioPlayback,ref=playback?.playlist;
     if(!playback||!ref?.auto||playback.paused||playback.generation!==c.generation)throw new DomainError(409,"Automatic playback changed");
     const list=s.audioPlaylists?.find(l=>l.id===ref.id&&l.revision===ref.revision),duration=s.audioTracks?.find(t=>t.assetId===playback.assetId)?.durationMs;
     if(!list||list.trackIds[ref.index]!==playback.assetId||!duration||playback.positionMs+Math.max(0,Date.now()-playback.startedAt)<duration)throw new DomainError(409,"Automatic playback not due");
     const index=ref.index+1,assetId=list.trackIds[index];
     if(!assetId){s.audioPlayback=null;break}
     if(!s.audioTracks?.find(t=>t.assetId===assetId)?.durationMs)throw new DomainError(409,"Next track has no verified duration");
     resourceId=randomUUID();s.audioPlayback={assetId,startedAt:Date.now(),positionMs:0,paused:false,loop:false,generation:resourceId,playlist:{id:list.id,revision:list.revision,index,auto:true}};break;
    }
    case "media.playlist.step":{
     assertGM(p);const playback=s.audioPlayback,ref=playback?.playlist;
     if(!playback||!ref||playback.generation!==c.generation)throw new DomainError(409,"Playback changed");
     const list=s.audioPlaylists?.find(l=>l.id===ref.id&&l.revision===ref.revision),index=ref.index+c.direction,assetId=list?.trackIds[index];
     if(!list||!assetId||!s.audioTracks?.some(t=>t.assetId===assetId))throw new DomainError(409,"Playlist boundary or changed");
     resourceId=randomUUID();s.audioPlayback={assetId,startedAt:Date.now(),positionMs:0,paused:false,loop:false,generation:resourceId,playlist:{id:list.id,revision:list.revision,index,...(ref.auto?{auto:true}:{})}};break;
    }
    case "media.play":{
     assertGM(p);if(!s.audioTracks?.some(t=>t.assetId===c.assetId))throw new DomainError(404,"Track unavailable");
     resourceId=randomUUID();const started={assetId:c.assetId,startedAt:Date.now(),positionMs:0,paused:false,loop:c.loop,generation:resourceId};
     if(c.channel)(s.audioChannels??={})[c.channel]=started;else s.audioPlayback=started;break;
    }
    case "media.pause":
    case "media.resume":
    case "media.stop":{
     assertGM(p);const playback=c.channel?s.audioChannels?.[c.channel]:s.audioPlayback;if(!playback||playback.generation!==c.generation)throw new DomainError(409,"Playback changed");
     if(c.type==="media.stop"){if(c.channel)delete s.audioChannels![c.channel];else s.audioPlayback=null;break}
     if(c.type==="media.pause"&&!playback.paused){playback.positionMs+=Math.max(0,Date.now()-playback.startedAt);playback.paused=true}
     if(c.type==="media.resume"&&playback.paused){playback.startedAt=Date.now();playback.paused=false}
     break;
    }
    case "map.movementMode":
     assertGM(p);if(s.combat?.phase==="active")throw new DomainError(409,"End combat before changing movement mode");remember(s);s.scene={...s.scene,movementMode:c.mode};break;
    case "map.terrainArt":
     assertGM(p);assertObjectAssets(s,c.art.atlases);remember(s);s.scene={...s.scene,terrainArt:c.art};break;
    case "map.atmosphere":
     assertGM(p);remember(s);s.scene={...s.scene,atmosphere:c.atmosphere??undefined};break;
    case "map.material":{
     assertGM(p);remember(s);const materials={...s.scene.terrainMaterials};if(c.material)materials[c.terrain]=c.material;else delete materials[c.terrain];s.scene={...s.scene,terrainMaterials:materials};break;
    }
    case "object.material":{
     assertGM(p);const object=s.objects.find(o=>o.id===c.objectId);if(!object)throw new DomainError(404,"Object unavailable");remember(s);if(c.material)object.material=c.material;else delete object.material;break;
    }
    case "light.appearance":{
     assertGM(p);const light=s.lights.find(l=>l.id===c.lightId);if(!light)throw new DomainError(404,"Light not found");remember(s);if(c.appearance)light.appearance=c.appearance;else delete light.appearance;break;
    }
    case "map.lighting":
     assertGM(p);remember(s);s.scene={...s.scene,lighting:c.lighting};break;
    case "area.create":
     assertGM(p);assertCell(s,c.area.from);assertCell(s,c.area.to);
     if((s.scene.areas??[]).length>=30)throw new DomainError(409,"Area limit");
     remember(s);resourceId=randomUUID();s.scene={...s.scene,areas:[...(s.scene.areas??[]),{...c.area,id:resourceId}]};break;
    case "area.delete":
     assertGM(p);if(!s.scene.areas?.some(a=>a.id===c.areaId))throw new DomainError(404,"Area unavailable");
     remember(s);s.scene={...s.scene,areas:s.scene.areas.filter(a=>a.id!==c.areaId)};break;
    case "template.save":{
     assertGM(p);const old=c.templateId?s.templates.find(t=>t.id===c.templateId):undefined;
     if(c.templateId&&(!old||old.revision!==c.revision))throw new DomainError(409,"Stale template revision");
     if(old&&s.characters.some(a=>a.templateId===old.id))throw new DomainError(409,"Template is assigned; create a new template");
     if(!old&&s.templates.length>=50)throw new DomainError(409,"Template limit");
     resourceId=old?.id??randomUUID();
     const template={...c.template,id:resourceId,revision:old?old.revision+1:0};
     if(old)s.templates[s.templates.indexOf(old)]=template;else s.templates.push(template);break;
    }
    case "template.delete":
     assertGM(p);
     if(!s.templates.some(t=>t.id===c.templateId&&t.revision===c.revision))throw new DomainError(409,"Stale template revision");
     if(s.characters.some(a=>a.templateId===c.templateId))throw new DomainError(409,"Template is assigned");
     s.templates=s.templates.filter(t=>t.id!==c.templateId);break;
    case "preparation.approve":{
     assertGM(p);const draft=s.preparations.find(d=>d.id===c.proposalId);
     if(!draft)throw new DomainError(404,"Preparation not found");
     const action=preparationActionSchema.parse(draft.action);
     if((action.type==="scene.import"||action.type==="scene.generate")&&s.combat)throw new DomainError(409,"End combat before activating a prepared scene");
     resourceId=applyCommand(s,p,{...action,id:c.id});
     s.preparations=s.preparations.filter(d=>d.id!==c.proposalId);break;
    }
    case "preparation.discard":
     assertGM(p);if(!s.preparations.some(d=>d.id===c.proposalId))throw new DomainError(404,"Preparation not found");
     s.preparations=s.preparations.filter(d=>d.id!==c.proposalId);break;
    case "rule.save":{
     assertGM(p);validateRule(c.rule);
     const old=c.ruleId?s.rules.find(r=>r.id===c.ruleId):undefined;
     if(c.ruleId&&(!old||old.revision!==c.revision))throw new DomainError(409,"Stale rule revision");
     if(!old&&s.rules.length>=200)throw new DomainError(409,"Rule limit");
     if(old){s.rules[s.rules.indexOf(old)]={...c.rule,id:old.id,revision:old.revision+1};resourceId=old.id}
     else{resourceId=randomUUID();s.rules.push({...c.rule,id:resourceId,revision:0})}break;
    }
    case "rule.delete":
     assertGM(p);if(!s.rules.some(r=>r.id===c.ruleId&&r.revision===c.revision))throw new DomainError(409,"Stale rule revision");
     s.rules=s.rules.filter(r=>r.id!==c.ruleId);break;
    case "rule.request":{
     if(p.role!=="player")throw new DomainError(403,"Player only");
     const actor=s.characters.find(a=>a.id===c.actorId&&a.owner===p.id),rule=s.rules.find(r=>r.id===c.ruleId&&r.playerRequestable);
     // Не различаем неизвестное, чужое и закрытое правило/чарник.
     if(!actor||!rule||actor.ruleset!==rule.edition)throw new DomainError(404,"Request unavailable");
     if(actor.revision!==c.revision||rule.revision!==c.ruleRevision)throw new DomainError(409,"Request revision changed");
     if(actor.hp===0||actor.vitals?.dead||effectiveConditions(actor).some(x=>["incapacitated","paralyzed","petrified","stunned","unconscious"].includes(x)))throw new DomainError(409,"Source cannot use this rule");
     const requests=s.ruleRequests??(s.ruleRequests=[]);
     if(requests.length>=50||requests.filter(r=>r.by===p.id).length>=5)throw new DomainError(409,"Pending request limit");
     if(requests.some(r=>r.by===p.id&&r.actorId===actor.id&&r.ruleId===rule.id))throw new DomainError(409,"Request already pending");
     resourceId=randomUUID();const combat=s.combat?.phase==="active"?{id:s.combat.id,round:s.combat.round}:undefined;
     requests.push({id:resourceId,by:p.id,actorId:actor.id,revision:actor.revision,ruleId:rule.id,ruleRevision:rule.revision,sceneId:s.scene.id,combat,note:c.note});
     break;
    }
    case "rule.request.cancel":{
     const request=(s.ruleRequests??[]).find(r=>r.id===c.requestId&&(p.role==="gm"||r.by===p.id));
     if(!request)throw new DomainError(404,"Request unavailable");
     s.ruleRequests=(s.ruleRequests??[]).filter(r=>r.id!==request.id);break;
    }
    case "rule.request.approve":{
     assertGM(p);
     const request=(s.ruleRequests??[]).find(r=>r.id===c.requestId);
     if(!request)throw new DomainError(404,"Request unavailable");
     const actor=s.characters.find(a=>a.id===request.actorId&&a.owner===request.by),rule=s.rules.find(r=>r.id===request.ruleId&&r.playerRequestable);
     const active=s.combat?.phase==="active"?s.combat:undefined;
     if(!actor||!rule||actor.revision!==request.revision||rule.revision!==request.ruleRevision||s.scene.id!==request.sceneId||active?.id!==request.combat?.id||active?.round!==request.combat?.round)throw new DomainError(409,"Request is stale");
     // Единственный исполнитель — существующий GM-only движок. Цели и стоимость
     // выбирает GM по актуальному состоянию. Удаление запроса входит в ту же транзакцию.
     resourceId=applyCommand(s,p,{type:"rule.execute",id:c.id,ruleId:rule.id,ruleRevision:rule.revision,actorId:actor.id,revision:actor.revision,targets:c.targets,combatCost:c.combatCost});
     s.ruleRequests=(s.ruleRequests??[]).filter(r=>r.id!==request.id);break;
    }
    case "rule.execute":{
     assertGM(p);const rule=s.rules.find(r=>r.id===c.ruleId);
     if(!rule)throw new DomainError(404,"Rule unavailable");
     chargeCombatCost(s,c.actorId,rule.actionCost,c.combatCost);
     const active=s.combat?.phase==="active"?s.combat:undefined;
     if(rule.effects.some(e=>e.kind==="condition"&&e.durationRounds!==undefined)){
      if(!active)throw new DomainError(409,"Timed conditions require active combat");
      const participants=new Set(s.tokens.filter(t=>active.combatants.some(a=>a.tokenId===t.id)).map(t=>t.actorId));
      if(c.targets.some(t=>!participants.has(t.actorId)))throw new DomainError(409,"Timed condition target is not a combatant");
     }
     resourceId=executeRule(rule,s.characters,p,c,s.rolls,undefined,active?.id);s.rolls=s.rolls.slice(-200);break;
    }
    case "prefab.capture":{
     assertGM(p);const existing=s.mapPrefabs??[];
     if(existing.length>=64)throw new DomainError(409,"Prefab library limit");
     const ids=new Set(c.objectIds);
     if(ids.size!==c.objectIds.length)throw new DomainError(400,"Duplicate object ID");
     const selected=s.objects.filter(o=>ids.has(o.id));
     if(selected.length!==ids.size)throw new DomainError(404,"Object unavailable");
     const left=Math.min(...selected.map(o=>o.x)),top=Math.min(...selected.map(o=>o.y));
     const objects=selected.map(({id,...o})=>({...o,x:o.x-left,y:o.y-top}));
     assertObjectAssets(s,objects);resourceId=randomUUID();s.mapPrefabs=[...existing,{id:resourceId,name:c.name,objects}];break;
    }
    case "prefab.delete":{
     assertGM(p);if(!s.mapPrefabs?.some(p=>p.id===c.prefabId))throw new DomainError(404,"Prefab unavailable");
     s.mapPrefabs=s.mapPrefabs.filter(p=>p.id!==c.prefabId);break;
    }
    case "mapAsset.register":{
     assertGM(p);const existing=s.mapAssets??[];const ids=new Set([...existing,...c.assets].map(a=>a.assetId));
     if(ids.size!==existing.length+c.assets.length||ids.size>256)throw new DomainError(409,"Duplicate map asset or library limit");
     if([...existing,...c.assets].reduce((n,a)=>n+a.bytes,0)>64*1024*1024)throw new DomainError(409,"Map asset quota");
     s.mapAssets=[...existing,...c.assets];resourceId=c.assets[0]!.assetId;break;
    }
    case "scene.importStack":{
     assertGM(p);if(s.combat)throw new DomainError(409,"End combat before importing a level stack");if(s.archives.length+c.maps.length>30)throw new DomainError(409,"Scene limit");if(c.activeIndex>=c.maps.length)throw new DomainError(400,"Invalid active floor");
     for(const m of c.maps)assertObjectAssets(s,[...m.objects,...(m.terrainArt?.atlases??[])]);
     const levels=c.maps.map(m=>{const level=fresh({id:randomUUID(),name:m.name,width:m.width,height:m.height,cellFeet:m.cellFeet,movementMode:m.movementMode,fog:true,visionRadius:m.visionRadius,visionMode:m.visionMode,lighting:m.lighting,atmosphere:m.atmosphere,terrainMaterials:m.terrainMaterials,terrainArt:m.terrainArt,areas:m.areas?.map(a=>({...a,id:randomUUID()}))});level.tiles=m.tiles;level.walls=m.walls.map(w=>({...w,id:randomUUID()}));level.lights=m.lights.map(l=>({...l,id:randomUUID()}));level.objects=m.objects.map(o=>({...o,id:randomUUID()}));return level});
     const links=(c.links??[]).map(l=>{const endpoint=(e:typeof l.from)=>{const level=levels[e.floor];if(!level||!inBounds(level.scene,e)||level.tiles.some(t=>t.x===e.x&&t.y===e.y&&t.terrain==="wall"))throw new DomainError(400,"Invalid stack portal endpoint");return {sceneId:level.scene.id,x:e.x,y:e.y}};if(l.from.floor===l.to.floor)throw new DomainError(400,"Invalid stack portal");return {id:randomUUID(),name:l.name,from:endpoint(l.from),to:endpoint(l.to)}});
     if((s.floorLinks?.length??0)+links.length>128)throw new DomainError(409,"Portal limit");s.floorLinks=[...(s.floorLinks??[]),...links];
     const target=levels[c.activeIndex]!;s.archives.push(...levels.filter(l=>l!==target));activate(s,target);resourceId=target.scene.id;break;
    }
    case "scene.import":{
     assertGM(p);if(s.archives.length>=30)throw new DomainError(409,"Scene limit");
     const m=c.map;assertObjectAssets(s,[...m.objects,...(m.terrainArt?.atlases??[])]);resourceId=randomUUID();
     const scene=fresh({id:resourceId,name:m.name,width:m.width,height:m.height,cellFeet:m.cellFeet,movementMode:m.movementMode,fog:true,visionRadius:m.visionRadius,visionMode:m.visionMode,lighting:m.lighting,atmosphere:m.atmosphere,terrainMaterials:m.terrainMaterials,terrainArt:m.terrainArt,areas:m.areas?.map(a=>({...a,id:randomUUID()}))});
     scene.tiles=m.tiles;scene.walls=m.walls.map(w=>({...w,id:randomUUID()}));scene.lights=m.lights.map(l=>({...l,id:randomUUID()}));scene.objects=m.objects.map(o=>({...o,id:randomUUID()}));
     activate(s,scene);break;
    }
    case "object.batch":{
     assertGM(p);
     const ids=new Set(c.objectIds);
     if(ids.size!==c.objectIds.length)throw new DomainError(400,"Duplicate object ID");
     const selected=s.objects.filter(o=>ids.has(o.id));
     if(selected.length!==ids.size)throw new DomainError(404,"Object unavailable");
     const op=c.operation;
     if(op.kind==="delete"){remember(s);s.objects=s.objects.filter(o=>!ids.has(o.id));break}
     const next=transformObjects(selected,op);
     if(next.some(o=>o.x<0||o.y<0||o.x+o.width>s.scene.width||o.y+o.height>s.scene.height))throw new DomainError(400,"Object outside scene");
     if(op.kind==="duplicate"){
      if(s.objects.length+next.length>300)throw new DomainError(409,"Object limit");
      remember(s);const added=next.map(o=>({...o,id:randomUUID()}));s.objects.push(...added);resourceId=added[0]!.id;break;
     }
     remember(s);const changes=new Map(next.map(o=>[o.id,o]));s.objects=s.objects.map(o=>changes.get(o.id)??o);break;
    }
    case "object.stamp":{
     assertGM(p);
     assertObjectAssets(s,c.objects);
     if(s.objects.length+c.objects.length>300)throw new DomainError(409,"Object limit");
     if(c.objects.some(o=>o.x+o.width>s.scene.width||o.y+o.height>s.scene.height))throw new DomainError(400,"Object outside scene");
     remember(s);const added=c.objects.map(o=>({...o,id:randomUUID()}));s.objects.push(...added);resourceId=added[0]!.id;break;
    }
    case "object.create":
    case "object.update":{
     assertGM(p);const o=c.object;assertObjectAssets(s,[o]);
     if(o.x+o.width>s.scene.width||o.y+o.height>s.scene.height)throw new DomainError(400,"Object outside scene");
     const old=c.type==="object.update"?s.objects.find(o=>o.id===c.objectId):undefined;
     if(c.type==="object.update"&&!old)throw new DomainError(404,"Object unavailable");
     if(!old&&s.objects.length>=300)throw new DomainError(409,"Object limit");
     remember(s);if(old){s.objects=s.objects.map(entry=>entry.id===old.id?{...o,id:old.id}:entry);resourceId=old.id}else{resourceId=randomUUID();s.objects.push({...o,id:resourceId})}break;
    }
    case "object.delete":
     assertGM(p);if(!s.objects.some(o=>o.id===c.objectId))throw new DomainError(404,"Object unavailable");remember(s);s.objects=s.objects.filter(o=>o.id!==c.objectId);break;
    case "scene.generate":{
     assertGM(p);if(s.archives.length>=30)throw new DomainError(409,"Scene limit");
     const result=generateDungeon(c.width,c.height,c.seed,c.rooms);
     resourceId=randomUUID();const generated=fresh({id:resourceId,name:c.name,width:c.width,height:c.height,fog:true,visionRadius:8,cellFeet:5});
     generated.tiles=result.tiles;activate(s,generated);break;
    }
    case "map.scale":
     assertGM(p);remember(s);s.scene={...s.scene,cellFeet:c.cellFeet};break;
    case "map.paintRect":{
     assertGM(p);assertCell(s,c.from);assertCell(s,c.to);
     const minX=Math.min(c.from.x,c.to.x),maxX=Math.max(c.from.x,c.to.x),minY=Math.min(c.from.y,c.to.y),maxY=Math.max(c.from.y,c.to.y);
     const inside=(p:Cell)=>p.x>=minX&&p.x<=maxX&&p.y>=minY&&p.y<=maxY;
     if(c.terrain==="wall"&&s.tokens.some(inside))throw new DomainError(409,"Occupied cell");
     remember(s);s.tiles=s.tiles.filter(t=>!inside(t));
     if(c.terrain!=="empty"){const terrain=c.terrain;for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++)s.tiles.push({x,y,terrain})}
     break;
    }
    case "map.redo":{
     assertGM(p);const next=s.redo.at(-1);if(!next)throw new DomainError(409,"No redo history");
     if(s.tokens.some(t=>next.tiles.some(tile=>tile.terrain==="wall"&&key(tile)===key(t))))throw new DomainError(409,"Redo would trap a token");
     s.redo.pop();s.history.push(mapState(s));s.history=s.history.slice(-25);Object.assign(s,next);break;
    }
    case "dice.macro.save":{
     let formula:string;try{formula=parseDiceFormula(c.formula).normalized}catch(e){throw new DomainError(400,(e as Error).message)}
     const existing=c.macroId?s.macros.find(m=>m.id===c.macroId&&m.owner===p.id):undefined;
     if(c.macroId&&!existing)throw new DomainError(404,"Macro unavailable");
     if(!existing&&s.macros.filter(m=>m.owner===p.id).length>=30)throw new DomainError(409,"Macro limit");
     if(existing){Object.assign(existing,{name:c.name,formula,private:c.private});resourceId=existing.id}
     else{resourceId=randomUUID();s.macros.push({id:resourceId,owner:p.id,name:c.name,formula,private:c.private})}
     break;
    }
    case "dice.macro.delete":
     if(!s.macros.some(m=>m.id===c.macroId&&m.owner===p.id))throw new DomainError(404,"Macro unavailable");
     s.macros=s.macros.filter(m=>m.id!==c.macroId);break;
    case "dice.formula":
    case "dice.macro.roll":{
     const macro=c.type==="dice.macro.roll"?s.macros.find(m=>m.id===c.macroId&&m.owner===p.id):undefined;
     if(c.type==="dice.macro.roll"&&!macro)throw new DomainError(404,"Macro unavailable");
     let parsed;try{parsed=parseDiceFormula(c.type==="dice.formula"?c.formula:macro!.formula)}catch(e){throw new DomainError(400,(e as Error).message)}
     const result=evaluateDiceFormula(parsed,sides=>randomInt(1,sides+1)),first=result.groups[0]!;
     resourceId=randomUUID();s.rolls.push({...result,id:resourceId,by:p.id,sides:first.sides,values:first.values,private:c.type==="dice.formula"?c.private:macro!.private,at:new Date().toISOString(),label:c.type==="dice.formula"?c.label:macro!.name});
     s.rolls=s.rolls.slice(-200);break;
    }
    case "character.attack":{
     assertGM(p);
     const attacker=s.characters.find(a=>a.id===c.actorId),target=s.characters.find(a=>a.id===c.targetId);
     if(!attacker||!target)throw new DomainError(404,"Character unavailable");
     chargeCombatCost(s,c.actorId,attacker.attacks?.find(a=>a.key===c.attackKey)?.actionCost,c.combatCost);
     resourceId=resolveAttack(attacker,target,p,c,s.rolls);s.rolls=s.rolls.slice(-200);break;
    }
    case "character.damage":
    case "character.rest":
    case "character.deathSave":
    case "character.spend":
    case "character.concentration":
    case "character.concentrationSave":{
     const actor=s.characters.find(a=>a.id===c.actorId);
     if(!actor)throw new DomainError(403,"Character unavailable");
     resourceId=applyCharacterRule(actor,p,c,s.rolls);s.rolls=s.rolls.slice(-200);break;
    }
    case "map.background":
     assertGM(p);remember(s);{const {backgroundId:_,backgroundTilesId:__,...scene}=s.scene;s.scene=c.backgroundId?{...scene,backgroundId:c.backgroundId}:scene}break;
    case "map.background.tiles":
     assertGM(p);if(s.scene.backgroundId!==c.backgroundId)throw new DomainError(409,"Background changed");s.scene={...s.scene,backgroundTilesId:c.backgroundId};break;
    case "bundle.approve":{
     assertGM(p);const b=s.bundles.find(b=>b.id===c.bundleId);if(!b)throw new DomainError(404,"Bundle not found");
     validateBundle(s,b);
     if(s.entities.length+b.nodes.length>5000||s.relations.length+b.edges.length>10000||s.characters.length+b.nodes.filter(n=>n.sheet).length>500)throw new DomainError(409,"World limit");
     const ids=new Map<string,string>();
     for(const n of b.nodes){const id=randomUUID();ids.set(n.key,id);s.entities.push({...n.entity,id,revision:0});
      if(n.sheet)s.characters.push({...n.sheet,id,revision:0})}
     const resolve=(e:DraftBundleInput["edges"][number]["from"])=>e.type==="existing"?e.id:ids.get(e.key)!;
     for(const e of b.edges)s.relations.push({id:randomUUID(),from:resolve(e.from),to:resolve(e.to),label:e.label,visibility:e.visibility});
     s.bundles=s.bundles.filter(b=>b.id!==c.bundleId);resourceId=c.bundleId;break;
    }
    case "bundle.discard":
     assertGM(p);if(!s.bundles.some(b=>b.id===c.bundleId))throw new DomainError(404,"Bundle not found");s.bundles=s.bundles.filter(b=>b.id!==c.bundleId);break;
    case "combat.economy":{
     const combat=getCombat(c.combatId);
     if(combat.phase!=="active"||combat.round!==c.round)throw new DomainError(409,"Combat turn changed");
     const token=s.tokens.find(t=>t.id===c.tokenId),entry=combat.combatants.find(a=>a.tokenId===c.tokenId);
     if(!token||!entry||(p.role!=="gm"&&(token.owner!==p.id||token.hidden)))throw new DomainError(403,"Combatant unavailable");
     if((entry.economyRevision??0)!==c.economyRevision)throw new DomainError(409,"Action economy changed");
     if(p.role!=="gm"){
      if(c.delta!==-1)throw new DomainError(403,"Only GM can restore actions");
      if(c.kind!=="reaction"&&combat.turnTokenId!==token.id)throw new DomainError(409,"Not your turn");
      const actor=s.characters.find(a=>a.id===token.actorId);
      if(actor&&(actor.hp===0||actor.vitals?.dead||effectiveConditions(actor).some(x=>["incapacitated","paralyzed","petrified","stunned","unconscious"].includes(x))))throw new DomainError(409,"Combatant cannot act");
     }
     const economy=entry.economy??{action:1,bonus:1,reaction:1},next=economy[c.kind]+c.delta;
     if(next<0||next>5)throw new DomainError(409,"Action economy limit");
     entry.economy={...economy,[c.kind]:next};entry.economyRevision=(entry.economyRevision??0)+1;break;
    }
    case "combat.dash":{
     const entry=movementEntry(s,p,c.context),economy=entry.economy??{action:1,bonus:1,reaction:1};
     if(economy.action<1)throw new DomainError(409,"Action unavailable");
     const extra=Math.min(entry.movementBase??0,movementSpeed(s,entry));
     if(!extra)throw new DomainError(409,"Movement unavailable");
     entry.economy={...economy,action:economy.action-1};entry.movementRemaining=Math.min(3000,(entry.movementRemaining??0)+extra);entry.economyRevision=(entry.economyRevision??0)+1;break;
    }
    case "combat.setup":{
     assertGM(p);if(s.combat)throw new DomainError(409,"Combat already exists");
     const ids=[...new Set(c.tokenIds)];if(ids.some(id=>!s.tokens.some(t=>t.id===id)))throw new DomainError(404,"Unknown combatant");
     resourceId=randomUUID();s.combat={id:resourceId,phase:"setup",round:0,turnTokenId:null,enforceMovement:c.enforceMovement??false,combatants:ids.map(tokenId=>({tokenId,initiative:null}))};break;
    }
    case "combat.initiative":{
     const combat=getCombat(c.combatId);if(combat.phase!=="setup")throw new DomainError(409,"Initiative locked");
     const token=s.tokens.find(t=>t.id===c.tokenId),entry=combat.combatants.find(a=>a.tokenId===c.tokenId);
     if(!token||!entry||(p.role!=="gm"&&(token.owner!==p.id||token.hidden)))throw new DomainError(403,"Combatant unavailable");
     if(p.role!=="gm"&&(c.value!==undefined||entry.initiative!==null))throw new DomainError(403,"Initiative already rolled or manual value forbidden");
     const actor=s.characters.find(a=>a.id===token.actorId),modifier=actor?Math.floor((actor.abilities.dex-10)/2):0;
     entry.initiative=c.value??randomInt(1,21)+modifier;break;
    }
    case "combat.begin":{
     assertGM(p);const combat=getCombat(c.combatId);
     if(combat.phase!=="setup"||combat.combatants.some(a=>a.initiative===null))throw new DomainError(409,"Initiative incomplete");
     combat.combatants.sort((a,b)=>(b.initiative??0)-(a.initiative??0));
     s.ruleRequests=[];combat.phase="active";combat.round=1;combat.turnTokenId=combat.combatants[0]!.tokenId;
     for(const a of combat.combatants){a.economy={action:1,bonus:1,reaction:1};a.economyRevision=(a.economyRevision??0)+1;if(combat.enforceMovement)resetMovement(s,a)}break;
    }
    case "combat.next":{
     assertGM(p);const combat=getCombat(c.combatId);
     if(combat.phase!=="active"||combat.round!==c.round||combat.turnTokenId!==c.turnTokenId)throw new DomainError(409,"Turn changed");
     const index=combat.combatants.findIndex(a=>a.tokenId===combat.turnTokenId);
     if(index<0)throw new DomainError(409,"Invalid combat state");
     const next=(index+1)%combat.combatants.length;if(next===0){s.ruleRequests=[];combat.round++;advanceTimedConditions(s,combat.id)}
     const incoming=combat.combatants[next]!;combat.turnTokenId=incoming.tokenId;
     incoming.economy={action:1,bonus:1,reaction:1};incoming.economyRevision=(incoming.economyRevision??0)+1;if(combat.enforceMovement)resetMovement(s,incoming);break;
    }
    case "combat.end":
     assertGM(p);getCombat(c.combatId);s.ruleRequests=[];advanceTimedConditions(s,c.combatId,true);s.combat=null;break;
    case "character.hp":{
     const actor=s.characters.find(a=>a.id===c.actorId);
     if(!actor||(p.role!=="gm"&&actor.owner!==p.id))throw new DomainError(403,"Character unavailable");
     if(actor.revision!==c.revision)throw new DomainError(409,"Stale character revision");
     if(actor.vitals?.dead&&c.delta>0)throw new DomainError(409,"GM must adjudicate revival");
     actor.hp=Math.max(0,Math.min(actor.maxHp,actor.hp+c.delta));if(actor.hp>0&&actor.vitals){actor.vitals.deathSuccesses=0;actor.vitals.deathFailures=0;actor.vitals.stable=false}if(actor.hp===0&&actor.vitals)actor.vitals.concentrating="";actor.revision++;resourceId=actor.id;break;
    }
    case "token.update":{
     assertGM(p);const t=s.tokens.find(t=>t.id===c.tokenId);if(!t)throw new DomainError(404,"Token not found");
     if(t.revision!==c.revision)throw new DomainError(409,"Stale token revision");
     if(c.actorId&&!s.characters.some(a=>a.id===c.actorId&&a.owner===c.owner))throw new DomainError(400,"Invalid character link");
     Object.assign(t,{name:c.name,owner:c.owner,hidden:c.hidden,revision:t.revision+1,...(c.darkvision!==undefined?{darkvision:c.darkvision}:{})});if(c.actorId)t.actorId=c.actorId;else delete t.actorId;resourceId=t.id;break;
    }
    case "token.delete":
     assertGM(p);if(!s.tokens.some(t=>t.id===c.tokenId))throw new DomainError(404,"Token not found");
     if(s.combat?.combatants.some(a=>a.tokenId===c.tokenId))throw new DomainError(409,"End combat before removing combatant");
     s.tokens=s.tokens.filter(t=>t.id!==c.tokenId);break;
    case "scene.create":{
     assertGM(p);if(s.archives.length>=30)throw new DomainError(409,"Scene limit");
     resourceId=randomUUID();activate(s,fresh({id:resourceId,name:c.name,width:c.width,height:c.height,fog:false,visionRadius:8}));break;
    }
    case "floorLink.create":{
     assertGM(p);const link=c.link;if(link.from.sceneId!==s.scene.id||link.from.sceneId===link.to.sceneId)throw new DomainError(400,"Invalid floor endpoints");
     const target=s.archives.find(a=>a.scene.id===link.to.sceneId);if(!target)throw new DomainError(404,"Scene not found");
     const valid=(level:SceneData,cell:Cell)=>inBounds(level.scene,cell)&&!level.tiles.some(t=>t.x===cell.x&&t.y===cell.y&&t.terrain==="wall");
     if(!valid(current(s),link.from)||!valid(target,link.to))throw new DomainError(400,"Invalid portal cell");
     const links=s.floorLinks??(s.floorLinks=[]);if(links.length>=128)throw new DomainError(409,"Portal limit");
     resourceId=randomUUID();links.push({...link,id:resourceId});break;
    }
    case "floorLink.delete":{
     assertGM(p);if(!s.floorLinks?.some(l=>l.id===c.linkId&&(l.from.sceneId===s.scene.id||l.to.sceneId===s.scene.id)))throw new DomainError(404,"Portal unavailable");s.floorLinks=s.floorLinks.filter(l=>l.id!==c.linkId);break;
    }
    case "floorLink.travel":{
     assertGM(p);if(s.combat)throw new DomainError(409,"End combat before changing floors");
     const link=s.floorLinks?.find(l=>l.id===c.linkId);if(!link)throw new DomainError(404,"Portal unavailable");
     const source=link.from.sceneId===s.scene.id?link.from:link.to.sceneId===s.scene.id?link.to:null;if(!source)throw new DomainError(409,"Portal not on active floor");
     const destination=source===link.from?link.to:link.from,target=s.archives.find(a=>a.scene.id===destination.sceneId);if(!target||target.combat)throw new DomainError(409,"Destination unavailable or in combat");
     if(!inBounds(s.scene,source)||blocked(s,source)||!inBounds(target.scene,destination)||target.tiles.some(t=>t.x===destination.x&&t.y===destination.y&&t.terrain==="wall"))throw new DomainError(409,"Portal obstructed");
     const ids=new Set(c.tokens.map(t=>t.id));if(ids.size!==c.tokens.length||target.tokens.length+ids.size>100||target.tokens.some(t=>ids.has(t.id)))throw new DomainError(409,"Invalid transfer");
     const moving=c.tokens.map(ref=>{const t=s.tokens.find(t=>t.id===ref.id);if(!t||t.revision!==ref.revision||Math.max(Math.abs(t.x-source.x),Math.abs(t.y-source.y))>1||movementCost(s.scene,t,source,s.tiles,s.walls,undefined)===null)throw new DomainError(409,"Token must be adjacent to portal and current");return t});
     // Allocate distinct reachable cells around the landing point, checking the same walls as normal movement.
     const occupied=new Set(target.tokens.map(key)),cells:Cell[]=[];
     for(let radius=0;radius<=3;radius++)for(let y=destination.y-radius;y<=destination.y+radius;y++)for(let x=destination.x-radius;x<=destination.x+radius;x++){
      const cell={x,y};if(Math.max(Math.abs(x-destination.x),Math.abs(y-destination.y))!==radius||!inBounds(target.scene,cell)||occupied.has(key(cell))||target.tiles.some(t=>t.x===x&&t.y===y&&t.terrain==="wall"))continue;
      if(radius&&movementCost(target.scene,destination,cell,target.tiles,target.walls,undefined)===null)continue;cells.push(cell);
     }
     if(cells.length<moving.length)throw new DomainError(409,"Not enough landing cells");
     s.tokens=s.tokens.filter(t=>!ids.has(t.id));target.tokens.push(...moving.map((t,i)=>({...t,...cells[i]!,revision:t.revision+1})));activate(s,target);resourceId=target.scene.id;break;
    }
    case "scene.activate":{
     assertGM(p);if(c.sceneId===s.scene.id)break;
     const target=s.archives.find(a=>a.scene.id===c.sceneId);if(!target)throw new DomainError(404,"Scene not found");activate(s,target);break;
    }
    case "wall.create":{
     assertGM(p);if(s.walls.length>=500)throw new DomainError(409,"Wall limit");
     const w=c.wall;if(w.ax>s.scene.width||w.bx>s.scene.width||w.ay>s.scene.height||w.by>s.scene.height||(!w.door&&w.open))throw new DomainError(400,"Invalid wall");
     remember(s);resourceId=randomUUID();s.walls.push({...w,id:resourceId});break;
    }
    case "wall.toggle":{
     assertGM(p);const w=s.walls.find(w=>w.id===c.wallId);if(!w||!w.door)throw new DomainError(404,"Door not found");
     remember(s);w.open=!w.open;break;
    }
    case "wall.delete":
     assertGM(p);if(!s.walls.some(w=>w.id===c.wallId))throw new DomainError(404,"Wall not found");remember(s);s.walls=s.walls.filter(w=>w.id!==c.wallId);break;
    case "light.create":
     assertGM(p);assertCell(s,c.light);if(s.lights.length>=100)throw new DomainError(409,"Light limit");remember(s);resourceId=randomUUID();s.lights.push({...c.light,id:resourceId});break;
    case "light.delete":
     assertGM(p);if(!s.lights.some(l=>l.id===c.lightId))throw new DomainError(404,"Light not found");remember(s);s.lights=s.lights.filter(l=>l.id!==c.lightId);break;
    case "fog.configure":
     assertGM(p);remember(s);s.scene={...s.scene,fog:c.enabled,visionRadius:c.visionRadius};break;
    case "fog.reveal":{
     assertGM(p);const found=new Map(s.explored.map(p=>[key(p),p]));for(const cell of c.cells){assertCell(s,cell);found.set(key(cell),cell)}remember(s);s.explored=[...found.values()];break;
    }
    case "fog.visionMode":
     assertGM(p);if((s.scene.visionMode??"party")!==c.mode){remember(s);s.scene={...s.scene,visionMode:c.mode};s.explored=[];s.individualExplored=[]}break;
    case "fog.reset":
     assertGM(p);remember(s);s.explored=[];s.individualExplored=[];break;
    case "map.undo":{
     assertGM(p);const previous=s.history.at(-1);if(!previous)throw new DomainError(409,"No map history");
     if(s.tokens.some(t=>previous.tiles.some(tile=>tile.terrain==="wall"&&key(tile)===key(t))))throw new DomainError(409,"Undo would trap a token");
     s.history.pop();s.redo.push(mapState(s));s.redo=s.redo.slice(-25);Object.assign(s,previous);break;
    }
    case "character.create":
     assertGM(p);validateSheetTemplate(c.sheet,s.templates);if(s.characters.length>=500)throw new DomainError(409,"Character limit");
     resourceId=randomUUID();s.characters.push({...c.sheet,id:resourceId,revision:0});break;
    case "character.update":{
     const actor=s.characters.find(a=>a.id===c.actorId);
     if(!actor||(p.role!=="gm"&&(actor.owner!==p.id||c.sheet.owner!==p.id)))throw new DomainError(403,"Character unavailable");
     if(actor.revision!==c.revision)throw new DomainError(409,"Stale character revision");
     if(p.role!=="gm"&&actor.templateId!==c.sheet.templateId)throw new DomainError(403,"GM assigns templates");
     validateSheetTemplate(c.sheet,s.templates);
     const updated={...c.sheet,id:actor.id,revision:actor.revision+1,...(actor.timedConditions?{timedConditions:actor.timedConditions}:{})};s.characters[s.characters.indexOf(actor)]=updated;resourceId=actor.id;
     for(const t of [s.tokens,...s.archives.map(a=>a.tokens)].flat().filter(t=>t.actorId===actor.id)){if(t.owner!==updated.owner){t.owner=updated.owner;t.revision++}}
     break;
    }
    case "token.create":
     assertGM(p);if(s.tokens.length>=100)throw new DomainError(409,"Token limit");
     assertCell(s,c.token);if(blocked(s,c.token))throw new DomainError(409,"Wall cell");
     if(c.token.actorId&&!s.characters.some(a=>a.id===c.token.actorId&&a.owner===c.token.owner))throw new DomainError(400,"Invalid character link");
     resourceId=randomUUID();s.tokens.push({...c.token,id:resourceId,revision:0});break;
    case "token.move":{
     const t=s.tokens.find(t=>t.id===c.tokenId);
     if(!t||(p.role!=="gm"&&(t.hidden||t.owner!==p.id)))throw new DomainError(403,"Token unavailable");
     if(t.revision!==c.revision)throw new DomainError(409,"Stale token revision");
     assertCell(s,c);if(blocked(s,c))throw new DomainError(409,"Wall cell");
     const override=p.role==="gm"&&c.teleport;
     const tracked=s.combat?.phase==="active"&&s.combat.enforceMovement&&s.combat.combatants.some(a=>a.tokenId===t.id);
     if(tracked&&!override){
      if(!c.movementContext||c.movementContext.tokenId!==t.id)throw new DomainError(409,"Movement context changed");
      const entry=movementEntry(s,p,c.movementContext);
      const known=p.role!=="gm"&&s.scene.fog?new Set([...exploredFor(s,p),...vision(s,undefined,p),t].map(key)):undefined;
      const cells=movementCost(s.scene,t,c,s.tiles,s.walls,known);
      if(cells===null)throw new DomainError(409,"No traversable path");
      const cost=Math.round(cells*(s.scene.cellFeet??5)*1000)/1000;
      if(cost>(entry.movementRemaining??0))throw new DomainError(409,"Movement budget exceeded");
      entry.movementRemaining=Math.round(((entry.movementRemaining??0)-cost)*1000)/1000;
      entry.economyRevision=(entry.economyRevision??0)+1;
     }else{
      if(c.movementContext&&!override)throw new DomainError(409,"Movement context changed");
      const known=p.role!=="gm"&&s.scene.fog&&s.scene.visionMode==="individual"?new Set([...exploredFor(s,p),...vision(s,undefined,p),t].map(key)):undefined;
      if(!override&&!findPath(s.scene,t,c,s.tiles,s.walls,known))throw new DomainError(409,"No traversable path");
     }
     Object.assign(t,{x:c.x,y:c.y,revision:t.revision+1});resourceId=t.id;break;
    }
    case "tile.paint":
     assertGM(p);assertCell(s,c);if(c.terrain==="wall"&&s.tokens.some(t=>key(t)===key(c)))throw new DomainError(409,"Occupied cell");remember(s);s.tiles=s.tiles.filter(t=>t.x!==c.x||t.y!==c.y);
     if(c.terrain!=="empty")s.tiles.push({x:c.x,y:c.y,terrain:c.terrain});break;
    case "chat.send":
     resourceId=randomUUID();s.chat.push({id:resourceId,by:p.id,text:c.text,private:c.private,at:new Date().toISOString()});s.chat=s.chat.slice(-200);break;
    case "dice.manual":
    case "dice.roll":{
     const mode=c.type==="dice.roll"?c.mode??"normal":"normal";
     if(c.type==="dice.roll"&&mode!=="normal"&&(c.sides!==20||c.count!==1))throw new DomainError(400,"Advantage requires one D20");
     if(c.type==="dice.manual"&&c.values.some(v=>v>c.sides))throw new DomainError(400,"Physical die value outside range");
     const values=c.type==="dice.manual"?c.values:Array.from({length:mode==="normal"?c.count:2},()=>randomInt(1,c.sides+1));
     const total=(mode==="advantage"?Math.max(...values):mode==="disadvantage"?Math.min(...values):values.reduce((a,b)=>a+b,0))+c.modifier;
     resourceId=randomUUID();s.rolls.push({id:resourceId,by:p.id,sides:c.sides,values,modifier:c.modifier,total,private:c.private,at:new Date().toISOString(),mode,manual:c.type==="dice.manual",...(c.label?{label:c.label}:{})});
     s.rolls=s.rolls.slice(-200);break;
    }
    case "world.update":{
     assertGM(p);const e=s.entities.find(e=>e.id===c.entityId);if(!e)throw new DomainError(404,"Entity unavailable");
     if(e.revision!==c.revision)throw new DomainError(409,"Stale lore revision");
     const index=s.entities.indexOf(e);s.entities[index]={...c.entity,id:e.id,revision:e.revision+1};resourceId=e.id;break;
    }
    case "world.unlink":
     assertGM(p);if(!s.relations.some(r=>r.id===c.relationId))throw new DomainError(404,"Relation unavailable");
     s.relations=s.relations.filter(r=>r.id!==c.relationId);break;
    case "world.create":
     assertGM(p);if(s.entities.length>=5000)throw new DomainError(409,"Entity limit");
     resourceId=randomUUID();s.entities.push({...c.entity,id:resourceId,revision:0});break;
    case "world.link":
     assertGM(p);if(s.relations.length>=10000)throw new DomainError(409,"Relation limit");
     if(!s.entities.some(e=>e.id===c.relation.from)||!s.entities.some(e=>e.id===c.relation.to))throw new DomainError(404,"Unknown endpoint");
     resourceId=randomUUID();s.relations.push({...c.relation,id:resourceId});break;
    case "draft.approve":{
     assertGM(p);const d=s.drafts.find(d=>d.id===c.draftId);
     if(!d)throw new DomainError(404,"Draft not found");
     if(d.target){
      const target=s.entities.find(e=>e.id===d.target!.entityId);
      if(!target||target.revision!==d.target.revision)throw new DomainError(409,"Draft target changed; review and create a fresh proposal");
      resourceId=target.id;s.entities[s.entities.indexOf(target)]={...d.entity,id:target.id,revision:target.revision+1};
     }else{
      if(s.entities.length>=5000)throw new DomainError(409,"Entity limit");
      resourceId=randomUUID();s.entities.push({...d.entity,id:resourceId,revision:0});
     }
     s.drafts=s.drafts.filter(d=>d.id!==c.draftId);break;
    }
    case "draft.discard":
     assertGM(p);if(!s.drafts.some(d=>d.id===c.draftId))throw new DomainError(404,"Draft not found");
     s.drafts=s.drafts.filter(d=>d.id!==c.draftId);break;
   }
 explore(s);
 return resourceId;
}
export function neighborhood(s:RoomState,p:Principal,uid:string,native?:Set<string>):{entities:Entity[];relations:Relation[]}{
 const view=project(s,p);const node=view.entities.find(e=>e.id===uid);
 if(!node)throw new DomainError(404,"Entity unavailable");
 const relations=view.relations.filter(r=>r.from===uid&&(!native||native.has(r.to))).slice(0,100);
 const ids=new Set([uid,...relations.map(r=>r.to)]);
 return {entities:view.entities.filter(e=>ids.has(e.id)),relations};
}
export function validateSheetTemplate(sheet:SheetInput,templates:SheetTemplate[]){
 const values=sheet.customValues??{};
 if(!sheet.templateId){if(Object.keys(values).length)throw new DomainError(400,"Custom values require a template");return}
 const template=templates.find(t=>t.id===sheet.templateId);if(!template)throw new DomainError(400,"Unknown sheet template");
 for(const [key,value] of Object.entries(values)){
  const field=template.fields.find(f=>f.key===key);
  if(!field||field.kind==="calculated"||typeof value!==(field.kind==="text"?"string":field.kind==="checkbox"?"boolean":"number"))throw new DomainError(400,"Invalid custom field "+key);
 }
}
export function validateBundle(s:RoomState,b:DraftBundleInput){
 for(const n of b.nodes)if(n.sheet)validateSheetTemplate(n.sheet,s.templates);
 const keys=new Set(b.nodes.map(n=>n.key));
 if(keys.size!==b.nodes.length)throw new DomainError(400,"Duplicate node key");
 for(const n of b.nodes)if(n.sheet&&(!["character","npc"].includes(n.entity.kind)||n.sheet.name!==n.entity.name))throw new DomainError(400,"Sheet must match NPC or character name");
 for(const e of b.edges)for(const endpoint of [e.from,e.to]){
  if(endpoint.type==="new"?!keys.has(endpoint.key):!s.entities.some(n=>n.id===endpoint.id))throw new DomainError(400,"Unknown relation endpoint");
 }
}
export function addBundle(s:RoomState,input:DraftBundleInput):DraftBundle{
 const b=draftBundleInput.parse(input);validateBundle(s,b);
 if(s.bundles.length>=20)throw new DomainError(409,"Bundle limit reached");
 const draft={...b,id:randomUUID(),createdAt:new Date().toISOString()};s.bundles.push(draft);return draft;
}
export function addDraft(s:RoomState,input:EntityInput,target?:DraftTarget):Draft{
 const entity=entityInput.parse(input),ref=target?draftTargetSchema.parse(target):undefined;
 if(ref&&!s.entities.some(e=>e.id===ref.entityId&&e.revision===ref.revision))throw new DomainError(409,"Draft target missing or stale");
 if(s.drafts.length>=100)throw new DomainError(409,"Draft limit reached");
 const draft:Draft={id:randomUUID(),entity,createdAt:new Date().toISOString(),...(ref?{target:ref}:{})};
 s.drafts.push(draft);return draft;
}
export function addPreparation(s:RoomState,title:string,input:PreparationAction):PreparationDraft{
 const action=preparationActionSchema.parse(input);
 const name=title.trim();if(!name||name.length>120)throw new DomainError(400,"Invalid preparation title");
 if(s.preparations.length>=20)throw new DomainError(409,"Preparation limit reached");
 // Validate against current data without publishing or allocating persistent state.
 applyCommand(structuredClone(s),{id:"gm",role:"gm"},{...action,id:randomUUID()});
 const draft={id:randomUUID(),title:name,createdAt:new Date().toISOString(),action};
 s.preparations.push(draft);return draft;
}
export interface Storage{
 createPreparation(title:string,input:PreparationAction):PreparationDraft|Promise<PreparationDraft>;
 exportState(p:Principal):RoomState|Promise<RoomState>;
 restoreState(p:Principal,state:RoomState):void|Promise<void>;
 createBundle(input:DraftBundleInput):DraftBundle|Promise<DraftBundle>;
 snapshot(p:Principal):Snapshot|Promise<Snapshot>;
 command(p:Principal,raw:unknown):Receipt|Promise<Receipt>;
 createDraft(input:EntityInput,target?:DraftTarget):Draft|Promise<Draft>;
 neighbors(p:Principal,uid:string):ReturnType<typeof neighborhood>|Promise<ReturnType<typeof neighborhood>>;
 close():void|Promise<void>;
}
