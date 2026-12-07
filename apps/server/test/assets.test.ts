import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {makeApp} from "../src/app.js";
const secrets={gm:"g".repeat(32),player:"p".repeat(32),display:"d".repeat(32),mcp:"m".repeat(32)};
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=","base64");
test("map upload requires GM, image access is revoked under fog and scene switch",async()=>{
 const root=mkdtempSync(join(tmpdir(),"loreforge-images-"));
 const {app}=await makeApp({dbPath:":memory:",assetRoot:root,origin:"http://localhost",secrets});
 const h=(token:string)=>({authorization:"Bearer "+token});
 try{
 const session=async(token:string)=>(await app.inject({url:"/api/v1/session",headers:h(token)})).json().snapshot;
 const sceneId=(await session(secrets.gm)).scene.id;
 const upload=(token:string,bytes:Buffer)=>app.inject({method:"POST",url:"/api/v1/map-background",headers:{...h(token),"content-type":"image/png","x-scene-id":sceneId},payload:bytes});
 assert.equal((await upload(secrets.player,png)).statusCode,403);
 assert.equal((await upload(secrets.gm,Buffer.from("not image"))).statusCode,400);
 const saved=await upload(secrets.gm,png);assert.equal(saved.statusCode,201);
 const id=saved.json().assetId;
 const jpeg=Buffer.from([255,216,255,224,255,217]).toString("base64");
 const tiles=Array.from({length:20*14},(_,i)=>({x:i%20,y:Math.floor(i/20),jpeg}));
 const tileUpload=await app.inject({method:"POST",url:"/api/v1/map-tiles/"+id,headers:h(secrets.gm),payload:{sceneId,tiles}});
 assert.equal(tileUpload.statusCode,200);
 const image=async(token:string)=>app.inject({url:"/api/v1/map-background/"+id,headers:h(token)});
 assert.equal((await image(secrets.player)).statusCode,200);assert.equal((await image(secrets.player)).headers["content-type"],"image/png");
 const command=(data:object)=>app.inject({method:"POST",url:"/api/v1/commands",headers:h(secrets.gm),payload:{id:randomUUID(),...data}});
 assert.equal((await command({type:"fog.configure",sceneId,enabled:true,visionRadius:8})).statusCode,200);
 assert.equal((await session(secrets.player)).scene.backgroundId,undefined);
 assert.equal((await image(secrets.player)).statusCode,404);
 const getTiles=async()=>app.inject({url:"/api/v1/map-tiles/"+id+"?cells=0,0%3B19,13",headers:h(secrets.player)});
 assert.deepEqual((await getTiles()).json(),{});
 assert.equal((await command({type:"fog.reveal",sceneId,cells:[{x:0,y:0}]})).statusCode,200);
 assert.deepEqual((await getTiles()).json(),{"0,0":jpeg});assert.equal((await image(secrets.display)).statusCode,404);assert.equal((await image(secrets.gm)).statusCode,200);
 assert.equal((await command({type:"scene.create",name:"Other",width:20,height:20})).statusCode,200);
 assert.equal((await image(secrets.gm)).statusCode,404);
 }finally{await app.close();rmSync(root,{recursive:true,force:true})}
});

test("individual fog enforces background tile authorization by named principal",async()=>{
 const root=mkdtempSync(join(tmpdir(),"lf-individual-tiles-"));
 const alice="a".repeat(32),bob="b".repeat(32);
 const {app}=await makeApp({dbPath:":memory:",assetRoot:root,origin:"http://localhost",secrets:{...secrets,players:{alice,bob}}});
 const h=(token:string)=>({authorization:"Bearer "+token});
 const command=async(data:object)=>{const r=await app.inject({method:"POST",url:"/api/v1/commands",headers:h(secrets.gm),payload:{id:randomUUID(),...data}});assert.equal(r.statusCode,200);return r.json()};
 try{
 const sceneId=(await app.inject({url:"/api/v1/session",headers:h(secrets.gm)})).json().snapshot.scene.id;
 const saved=await app.inject({method:"POST",url:"/api/v1/map-background",headers:{...h(secrets.gm),"content-type":"image/png","x-scene-id":sceneId},payload:png});
 assert.equal(saved.statusCode,201);const id=saved.json().assetId;
 const jpeg=Buffer.from([255,216,255,224,255,217]).toString("base64");
 const tiles=Array.from({length:20*14},(_,i)=>({x:i%20,y:Math.floor(i/20),jpeg}));
 assert.equal((await app.inject({method:"POST",url:"/api/v1/map-tiles/"+id,headers:h(secrets.gm),payload:{sceneId,tiles}})).statusCode,200);
 await command({type:"token.create",sceneId,token:{name:"Alice",owner:"player:alice",hidden:false,x:1,y:1}});
 await command({type:"token.create",sceneId,token:{name:"Bob",owner:"player:bob",hidden:false,x:17,y:1}});
 await command({type:"fog.configure",sceneId,enabled:true,visionRadius:2});
 await command({type:"fog.visionMode",sceneId,mode:"individual"});
 const get=async(token:string)=>{const r=await app.inject({url:"/api/v1/map-tiles/"+id+"?cells=1,1%3B17,1%3B10,8",headers:h(token)});assert.equal(r.statusCode,200);return r.json()};
 assert.deepEqual(await get(alice),{"1,1":jpeg});
 assert.deepEqual(await get(bob),{"17,1":jpeg});
 assert.deepEqual(await get(secrets.player),{});
 assert.deepEqual(await get(secrets.display),{"1,1":jpeg,"17,1":jpeg});
 assert.equal((await app.inject({url:"/api/v1/map-background/"+id,headers:h(alice)})).statusCode,404);
 await command({type:"fog.reveal",sceneId,cells:[{x:10,y:8}]});
 assert.deepEqual(await get(alice),{"1,1":jpeg,"10,8":jpeg});
 assert.deepEqual(await get(bob),{"17,1":jpeg,"10,8":jpeg});
 }finally{await app.close();rmSync(root,{recursive:true,force:true})}
});

test("client commands cannot forge background or tile registration; clear and undo remain available",async()=>{
 const root=mkdtempSync(join(tmpdir(),"lf-map-integrity-"));
 const {app}=await makeApp({dbPath:":memory:",assetRoot:root,origin:"http://localhost",secrets});
 const h={authorization:"Bearer "+secrets.gm};
 const snapshot=async()=>(await app.inject({url:"/api/v1/session",headers:h})).json().snapshot;
 try{
 const sceneId=(await snapshot()).scene.id;
 const command=(data:object)=>app.inject({method:"POST",url:"/api/v1/commands",headers:h,payload:{id:randomUUID(),sceneId,...data}});
 const id=randomUUID(),before=(await snapshot()).sequence;
 assert.equal((await command({type:"map.background",backgroundId:id})).statusCode,403);
 assert.equal((await command({type:"map.background.tiles",backgroundId:id})).statusCode,403);
 assert.equal((await snapshot()).sequence,before);
 const saved=await app.inject({method:"POST",url:"/api/v1/map-background",headers:{...h,"content-type":"image/png","x-scene-id":sceneId},payload:png});
 assert.equal(saved.statusCode,201);const assetId=saved.json().assetId;
 assert.equal((await command({type:"map.background.tiles",backgroundId:assetId})).statusCode,403);
 assert.equal((await snapshot()).scene.backgroundTilesId,undefined);
 assert.equal((await command({type:"map.background",backgroundId:null})).statusCode,200);
 assert.equal((await snapshot()).scene.backgroundId,undefined);
 assert.equal((await command({type:"map.background",backgroundId:assetId})).statusCode,403);
 assert.equal((await command({type:"map.undo"})).statusCode,200);
 assert.equal((await snapshot()).scene.backgroundId,assetId);
 }finally{await app.close();rmSync(root,{recursive:true,force:true})}
});
