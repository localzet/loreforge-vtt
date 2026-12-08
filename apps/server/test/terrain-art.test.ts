import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
test("terrain art is GM-only, fog-projected, independent of geometry and undoable",()=>{
 const s=new Store(":memory:");try{
 const run=(data:object,who:typeof gm|typeof p=gm)=>s.command(who,{id:randomUUID(),...data});
 const sceneId=s.snapshot(gm).scene.id,assetId=randomUUID(),other=randomUUID();
 const meta={name:"Atlas",category:"Terrain",author:"Author",license:"CC0-1.0",tags:[],width:1,height:1,mime:"image/png",bytes:100};
 run({type:"mapAsset.register",assets:[{...meta,assetId},{...meta,assetId:other}]});
 const art={style:"textured",atlases:[{terrain:"grass",assetId},{terrain:"water",assetId:other}]};
 const cmd={type:"map.terrainArt",sceneId,art};
 assert.throws(()=>run(cmd,p),/GM only/);
 assert.throws(()=>run({...cmd,art:{...art,atlases:[{terrain:"grass",assetId:randomUUID()}]}}),/Unknown map asset/);
 run({type:"tile.paint",sceneId,x:1,y:1,terrain:"grass"});run({type:"tile.paint",sceneId,x:4,y:4,terrain:"water"});
 run({type:"fog.configure",sceneId,enabled:true,visionRadius:1});
 const tiles=s.snapshot(gm).tiles;
 run(cmd);assert.deepEqual(s.snapshot(gm).tiles,tiles);
 assert.deepEqual(s.snapshot(p).scene.terrainArt?.atlases,[]);
 run({type:"fog.reveal",sceneId,cells:[{x:1,y:1}]});
 assert.deepEqual(s.snapshot(p).scene.terrainArt?.atlases,[{terrain:"grass",assetId}]);
 run({type:"map.undo",sceneId});run({type:"map.undo",sceneId});assert.equal(s.snapshot(gm).scene.terrainArt,undefined);
 run({type:"map.redo",sceneId});assert.equal(s.snapshot(gm).scene.terrainArt?.style,"textured");
 }finally{s.close()}
});
