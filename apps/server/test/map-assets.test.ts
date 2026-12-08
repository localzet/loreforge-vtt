import test from "node:test";
import assert from "node:assert/strict";
import {createHash,randomUUID} from "node:crypto";
import {mkdtempSync,rmSync,readdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {makeApp} from "../src/app.js";
import {AssetStore} from "../src/assets.js";
import {Store} from "../src/store.js";
import {exportCampaign,importCampaign,validateArchive} from "../src/campaign-archive.js";
const a={gm:"a".repeat(32),player:"b".repeat(32),display:"c".repeat(32),mcp:"d".repeat(32)},b={gm:"e".repeat(32),player:"f".repeat(32),display:"g".repeat(32),mcp:"h".repeat(32)};
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf5sAAAAASUVORK5CYII=","base64");
const asset={assetId:randomUUID(),name:"Rug",category:"Furniture",author:"Test author",license:"CC0-1.0",tags:["rug"],width:2,height:1,mime:"image/png",bytes:png.length};
const entry={asset,base64:png.toString("base64"),sha256:createHash("sha256").update(png).digest("hex")};
const pack={format:"loreforge-map-assets",version:1,assets:[entry]};
test("map assets authorize bytes by projected objects, reject forgery and isolate campaigns",async()=>{
 const root=mkdtempSync(join(tmpdir(),"lf-props-"));const {app}=await makeApp({dbPath:":memory:",assetRoot:join(root,"a"),origin:"http://localhost",secrets:a,campaigns:[{id:"second",name:"Second",dbPath:":memory:",assetRoot:join(root,"b"),secrets:b}]});
 const h=(token:string)=>({authorization:"Bearer "+token});
 const upload=(token:string,payload:object=pack)=>app.inject({method:"POST",url:"/api/v1/map-assets",headers:h(token),payload});
 const session=async(token:string)=>(await app.inject({url:"/api/v1/session",headers:h(token)})).json().snapshot;
 const cmd=(token:string,data:object)=>app.inject({method:"POST",url:"/api/v1/commands",headers:h(token),payload:{id:randomUUID(),...data}});
 try{
 assert.equal((await upload(a.player)).statusCode,403);
 assert.equal((await upload(a.gm,{...pack,assets:[{...entry,sha256:"0".repeat(64)}]})).statusCode,400);
 const saved=await upload(a.gm);assert.equal(saved.statusCode,201,saved.body);const assetId=saved.json().ids[asset.assetId];
 const read=(token:string)=>app.inject({url:"/api/v1/map-assets/"+assetId,headers:h(token)});
 assert.equal((await read(a.gm)).statusCode,200);assert.equal((await read(a.player)).statusCode,404);assert.equal((await read(b.gm)).statusCode,404);
 assert.equal((await session(a.player)).mapAssets.length,0);
 assert.equal((await cmd(a.gm,{type:"mapAsset.register",assets:[asset]})).statusCode,403);
 const sceneId=(await session(a.gm)).scene.id,object={name:"Rug",kind:"marker",x:1,y:1,width:2,height:1,hidden:false,assetId};
 assert.equal((await cmd(a.gm,{type:"fog.configure",sceneId,enabled:true,visionRadius:1})).statusCode,200);
 assert.equal((await cmd(a.gm,{type:"object.create",sceneId,object:{...object,assetId:randomUUID()}})).statusCode,400);
 const created=await cmd(a.gm,{type:"object.create",sceneId,object});assert.equal(created.statusCode,200,created.body);
 assert.equal((await read(a.player)).statusCode,404);
 await cmd(a.gm,{type:"fog.reveal",sceneId,cells:[{x:1,y:1}]});assert.equal((await read(a.player)).statusCode,404);
 await cmd(a.gm,{type:"fog.reveal",sceneId,cells:[{x:2,y:1}]});assert.equal((await read(a.player)).statusCode,200);
 assert.equal((await read(b.player)).statusCode,404);
 await cmd(a.gm,{type:"object.update",sceneId,objectId:created.json().resourceId,object:{...object,hidden:true}});assert.equal((await read(a.player)).statusCode,404);
 assert.equal((await cmd(a.gm,{type:"map.terrainArt",sceneId,art:{style:"textured",atlases:[{terrain:"grass",assetId}]}})).statusCode,200);
 assert.equal((await cmd(a.gm,{type:"tile.paint",sceneId,x:4,y:4,terrain:"grass"})).statusCode,200);
 assert.equal((await read(a.player)).statusCode,404);
 assert.equal((await cmd(a.gm,{type:"fog.reveal",sceneId,cells:[{x:4,y:4}]})).statusCode,200);
 assert.equal((await read(a.player)).statusCode,200);assert.equal((await read(b.player)).statusCode,404);
 assert.equal((await cmd(a.gm,{type:"map.terrainArt",sceneId,art:{style:"flat",atlases:[{terrain:"grass",assetId}]}})).statusCode,200);
 assert.equal((await read(a.player)).statusCode,404);
 }finally{await app.close();rmSync(root,{recursive:true,force:true})}
});
test("campaign archive includes asset provenance and bytes and remaps restored object references",async()=>{
 const root=mkdtempSync(join(tmpdir(),"lf-props-archive-")),source=new Store(":memory:"),dest=new Store(":memory:"),files=new AssetStore(join(root,"source")),target=new AssetStore(join(root,"target")),gm={id:"gm",role:"gm"} as const;
 try{
 const assetId=files.putProp(png,"image/png");source.command(gm,{type:"mapAsset.register",id:randomUUID(),assets:[{...asset,assetId}]});
 const sceneId=source.snapshot(gm).scene.id,objectId=source.command(gm,{type:"object.create",id:randomUUID(),sceneId,object:{name:"Rug",kind:"marker",x:1,y:1,width:2,height:1,hidden:true,assetId}}).resourceId!;
 const prefabId=source.command(gm,{type:"prefab.capture",id:randomUUID(),sceneId,name:"Rug set",objectIds:[objectId]}).resourceId!;
 source.command(gm,{type:"map.terrainArt",id:randomUUID(),sceneId,art:{style:"textured",atlases:[{terrain:"grass",assetId}]}});
 const archive=await exportCampaign(source,files,gm,"Props");
 assert.equal(archive.mapAssets[0]!.asset.license,"CC0-1.0");assert.equal(archive.mapPrefabs[0]!.id,prefabId);assert.equal(archive.mapPrefabs[0]!.objects[0]!.x,0);assert.equal(archive.mapPrefabs[0]!.objects[0]!.hidden,true);
 const missing=structuredClone(archive);missing.mapAssets=[];assert.throws(()=>validateArchive(missing),/Missing (map|prefab) asset/);
 await importCampaign(dest,target,gm,archive);const restored=dest.snapshot(gm),newId=restored.mapAssets![0]!.assetId;
 assert.notEqual(newId,assetId);assert.equal(restored.objects[0]!.assetId,newId);assert.deepEqual(target.getProp(newId).bytes,png);assert.equal(restored.mapPrefabs![0]!.objects[0]!.assetId,newId);assert.equal(restored.scene.terrainArt?.atlases[0]?.assetId,newId);assert.equal(restored.mapPrefabs![0]!.objects[0]!.hidden,true);assert.equal(dest.snapshot({id:"player",role:"player"}).mapPrefabs?.length,0);
 }finally{source.close();dest.close();rmSync(root,{recursive:true,force:true})}
});

test("batch storage validates all images and reserves count before writing",()=>{
 const root=mkdtempSync(join(tmpdir(),"lf-prop-batch-")),files=new AssetStore(root);
 try{
  const valid={bytes:png,mime:"image/png"};
  assert.throws(()=>files.putProps([valid,{bytes:Buffer.from("bad"),mime:"image/png"}]),/Invalid/);
  assert.deepEqual(readdirSync(root),[]);
  assert.throws(()=>files.putProps([valid,{bytes:Buffer.alloc(512*1024+1),mime:"image/png"}]),/512 KiB/);
  assert.deepEqual(readdirSync(root),[]);
  assert.deepEqual(files.putProps([]),[]);
  const ids=files.putProps([valid,valid]);assert.equal(ids.length,2);assert.notEqual(ids[0],ids[1]);assert.deepEqual(files.getProp(ids[0]!).bytes,png);
  for(let i=0;i<253;i++)writeFileSync(join(root,"quota-fixture-"+i+".prop"),Buffer.alloc(0));
  const before=readdirSync(root).sort();
  assert.throws(()=>files.putProps([valid,valid]),/quota/);
  assert.deepEqual(readdirSync(root).sort(),before);
  const last=files.putProp(png,"image/png");assert.deepEqual(files.getProp(last).bytes,png);assert.equal(readdirSync(root).length,256);
 }finally{rmSync(root,{recursive:true,force:true})}
});
