import {randomUUID,randomInt,createHash} from "node:crypto";
import {key,inBounds,findPath,visibleCells,knownWall} from "@loreforge/geometry";
import type {Principal,Snapshot,Command,Receipt,EntityInput,Draft,Entity,Relation,SceneData,SceneMeta,Cell} from "@loreforge/contracts";
export class DomainError extends Error {constructor(public readonly status:number,message:string){super(message)}}
const assertGM=(p:Principal)=>{if(p.role!=="gm")throw new DomainError(403,"GM only")};
const initialScene:SceneMeta={id:"00000000-0000-4000-8000-000000000001",name:"Первая сцена",width:20,height:14,fog:false,visionRadius:8};
const fresh=(scene:SceneMeta):SceneData=>({scene,tokens:[],tiles:[],walls:[],lights:[],explored:[]});
type MapHistory=Pick<SceneData,"scene"|"tiles"|"walls"|"lights"|"explored">;
export type RoomState=Omit<Snapshot,"scenes"|"visible">&{archives:SceneData[];history:MapHistory[]};
export const empty=():RoomState=>({sequence:0,...fresh({...initialScene}),characters:[],rolls:[],entities:[],relations:[],drafts:[],archives:[],history:[]});
export function normalizeState(raw:unknown):RoomState{
 const s=raw as Partial<RoomState>;return {...empty(),...s,scene:s.scene??{...initialScene},characters:s.characters??[],walls:s.walls??[],lights:s.lights??[],explored:s.explored??[],archives:s.archives??[],history:s.history??[]};
}
const current=(s:RoomState):SceneData=>({scene:s.scene,tokens:s.tokens,tiles:s.tiles,walls:s.walls,lights:s.lights,explored:s.explored});
const remember=(s:RoomState)=>{s.history.push(structuredClone({scene:s.scene,tiles:s.tiles,walls:s.walls,lights:s.lights,explored:s.explored}));s.history=s.history.slice(-25)};
const assertCell=(s:RoomState,p:Cell)=>{if(!inBounds(s.scene,p))throw new DomainError(400,"Cell outside scene")};
const blocked=(s:RoomState,p:Cell)=>s.tiles.some(t=>t.x===p.x&&t.y===p.y&&t.terrain==="wall");
const vision=(s:RoomState)=>visibleCells(s.scene,s.tokens.filter(t=>t.owner==="player"&&!t.hidden),s.tiles,s.walls);
function explore(s:RoomState){if(s.scene.fog){const found=new Map(s.explored.map(p=>[key(p),p]));for(const p of vision(s))found.set(key(p),p);s.explored=[...found.values()]}}
function activate(s:RoomState,target:SceneData){s.archives=s.archives.filter(a=>a.scene.id!==target.scene.id);s.archives.push(current(s));Object.assign(s,target,{history:[]})}

export const commandHash=(c:Command)=>createHash("sha256").update(JSON.stringify(c)).digest("hex");
export function project(s:RoomState,p:Principal):Snapshot{
 const {archives,history:_history,...view}=s;
 if(p.role==="gm")return {...view,scenes:[view.scene,...archives.map(a=>a.scene)],visible:[]};
 const entities=s.entities.filter(e=>e.visibility==="public"),knownEntities=new Set(entities.map(e=>e.id));
 const characters=p.role==="player"?s.characters.filter(c=>c.owner===p.id):[],ownActors=new Set(characters.map(c=>c.id));
 const visible=s.scene.fog?vision(s):[],visibleKeys=new Set(visible.map(key)),exploredKeys=new Set([...s.explored,...visible].map(key));
 const tokens=s.tokens.filter(t=>!t.hidden&&(!s.scene.fog||visibleKeys.has(key(t)))).map(t=>{const {actorId,...safe}=t;return actorId&&ownActors.has(actorId)?{...safe,actorId}:safe});
 return {...view,scenes:[view.scene],visible,characters,tokens,tiles:s.scene.fog?s.tiles.filter(t=>exploredKeys.has(key(t))):s.tiles,walls:s.scene.fog?s.walls.filter(w=>knownWall(w,exploredKeys)):s.walls,lights:s.scene.fog?s.lights.filter(l=>exploredKeys.has(key(l))):s.lights,rolls:s.rolls.filter(r=>!r.private||r.by===p.id),entities,relations:s.relations.filter(r=>r.visibility==="public"&&knownEntities.has(r.from)&&knownEntities.has(r.to)),drafts:[]};
}
export function applyCommand(s:RoomState,p:Principal,c:Command):string|undefined{
 if(p.role==="display")throw new DomainError(403,"Display is read only");
 let resourceId:string|undefined;
 if("sceneId" in c&&c.type!=="scene.activate"&&c.sceneId&&c.sceneId!==s.scene.id)throw new DomainError(409,"Scene changed");
   switch(c.type){
    case "scene.create":{
     assertGM(p);if(s.archives.length>=30)throw new DomainError(409,"Scene limit");
     resourceId=randomUUID();activate(s,fresh({id:resourceId,name:c.name,width:c.width,height:c.height,fog:false,visionRadius:8}));break;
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
    case "fog.reset":
     assertGM(p);remember(s);s.explored=[];break;
    case "map.undo":{
     assertGM(p);const previous=s.history.at(-1);if(!previous)throw new DomainError(409,"No map history");
     if(s.tokens.some(t=>previous.tiles.some(tile=>tile.terrain==="wall"&&key(tile)===key(t))))throw new DomainError(409,"Undo would trap a token");
     s.history.pop();Object.assign(s,previous);break;
    }
    case "character.create":
     assertGM(p);if(s.characters.length>=500)throw new DomainError(409,"Character limit");
     resourceId=randomUUID();s.characters.push({...c.sheet,id:resourceId,revision:0});break;
    case "character.update":{
     const actor=s.characters.find(a=>a.id===c.actorId);
     if(!actor||(p.role!=="gm"&&(actor.owner!==p.id||c.sheet.owner!==p.id)))throw new DomainError(403,"Character unavailable");
     if(actor.revision!==c.revision)throw new DomainError(409,"Stale character revision");
     Object.assign(actor,c.sheet,{revision:actor.revision+1});resourceId=actor.id;
     for(const t of [s.tokens,...s.archives.map(a=>a.tokens)].flat().filter(t=>t.actorId===actor.id)){if(t.owner!==actor.owner){t.owner=actor.owner;t.revision++}}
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
     if(!(p.role==="gm"&&c.teleport)&&!findPath(s.scene,t,c,s.tiles,s.walls))throw new DomainError(409,"No traversable path");
     Object.assign(t,{x:c.x,y:c.y,revision:t.revision+1});resourceId=t.id;break;
    }
    case "tile.paint":
     assertGM(p);assertCell(s,c);if(c.terrain==="wall"&&s.tokens.some(t=>key(t)===key(c)))throw new DomainError(409,"Occupied cell");remember(s);s.tiles=s.tiles.filter(t=>t.x!==c.x||t.y!==c.y);
     if(c.terrain!=="empty")s.tiles.push({x:c.x,y:c.y,terrain:c.terrain});break;
    case "dice.roll":{
     const values=Array.from({length:c.count},()=>randomInt(1,c.sides+1));
     resourceId=randomUUID();s.rolls.push({id:resourceId,by:p.id,sides:c.sides,values,modifier:c.modifier,total:values.reduce((a,b)=>a+b,0)+c.modifier,private:c.private,at:new Date().toISOString()});
     s.rolls=s.rolls.slice(-200);break;
    }
    case "world.create":
     assertGM(p);if(s.entities.length>=5000)throw new DomainError(409,"Entity limit");
     resourceId=randomUUID();s.entities.push({...c.entity,id:resourceId});break;
    case "world.link":
     assertGM(p);if(s.relations.length>=10000)throw new DomainError(409,"Relation limit");
     if(!s.entities.some(e=>e.id===c.relation.from)||!s.entities.some(e=>e.id===c.relation.to))throw new DomainError(404,"Unknown endpoint");
     resourceId=randomUUID();s.relations.push({...c.relation,id:resourceId});break;
    case "draft.approve":{
     assertGM(p);const d=s.drafts.find(d=>d.id===c.draftId);
     if(!d)throw new DomainError(404,"Draft not found");
     if(s.entities.length>=5000)throw new DomainError(409,"Entity limit");
     resourceId=randomUUID();s.entities.push({...d.entity,id:resourceId});s.drafts=s.drafts.filter(d=>d.id!==c.draftId);break;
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
export interface Storage{
 snapshot(p:Principal):Snapshot|Promise<Snapshot>;
 command(p:Principal,raw:unknown):Receipt|Promise<Receipt>;
 createDraft(input:EntityInput):Draft|Promise<Draft>;
 neighbors(p:Principal,uid:string):ReturnType<typeof neighborhood>|Promise<ReturnType<typeof neighborhood>>;
 close():void|Promise<void>;
}
