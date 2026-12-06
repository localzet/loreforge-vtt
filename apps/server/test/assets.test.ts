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
 const image=async(token:string)=>app.inject({url:"/api/v1/map-background/"+id,headers:h(token)});
 assert.equal((await image(secrets.player)).statusCode,200);assert.equal((await image(secrets.player)).headers["content-type"],"image/png");
 const command=(data:object)=>app.inject({method:"POST",url:"/api/v1/commands",headers:h(secrets.gm),payload:{id:randomUUID(),...data}});
 assert.equal((await command({type:"fog.configure",sceneId,enabled:true,visionRadius:8})).statusCode,200);
 assert.equal((await session(secrets.player)).scene.backgroundId,undefined);
 assert.equal((await image(secrets.player)).statusCode,404);assert.equal((await image(secrets.display)).statusCode,404);assert.equal((await image(secrets.gm)).statusCode,200);
 assert.equal((await command({type:"scene.create",name:"Other",width:20,height:20})).statusCode,200);
 assert.equal((await image(secrets.gm)).statusCode,404);
 }finally{await app.close();rmSync(root,{recursive:true,force:true})}
});
