import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {makeApp} from "../src/app.js";
const secrets={gm:"g".repeat(32),player:"p".repeat(32),display:"d".repeat(32),mcp:"m".repeat(32)};
test("3D level preview is bounded and GM-only",async()=>{
 const {app}=await makeApp({dbPath:":memory:",secrets,origin:"http://localhost"});
 try{
  const headers=(token:string)=>({authorization:"Bearer "+token});
  const initial=(await app.inject({url:"/api/v1/session",headers:headers(secrets.gm)})).json().snapshot;
  const created=await app.inject({method:"POST",url:"/api/v1/commands",headers:headers(secrets.gm),payload:{id:randomUUID(),type:"scene.create",name:"Upper floor",width:8,height:8}});
  assert.equal(created.statusCode,200);
  const levels=await app.inject({url:"/api/v1/map-levels?ids="+initial.scene.id,headers:headers(secrets.gm)});
  assert.equal(levels.statusCode,200);
  const data=levels.json() as Array<{scene:{id:string};tiles:unknown[];walls:unknown[];lights:unknown[];objects:unknown[];tokens:unknown[]}>;
  assert.equal(data.length,1);assert.equal(data[0]!.scene.id,initial.scene.id);
  assert.deepEqual(Object.keys(data[0]!).sort(),["lights","objects","scene","tiles","tokens","walls"]);
  assert.equal((await app.inject({url:"/api/v1/map-levels?ids="+initial.scene.id})).statusCode,401);
  assert.equal((await app.inject({url:"/api/v1/map-levels?ids="+initial.scene.id,headers:headers(secrets.player)})).statusCode,403);
  assert.equal((await app.inject({url:"/api/v1/map-levels?ids="+randomUUID(),headers:headers(secrets.gm)})).json().length,0);
  assert.equal((await app.inject({url:"/api/v1/map-levels?ids=not-a-uuid",headers:headers(secrets.gm)})).statusCode,400);
 }finally{await app.close()}
});
