import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {makeApp} from "../src/app.js";
import {PlayerDirectory} from "../src/players.js";
const a={gm:"a".repeat(32),player:"b".repeat(32),display:"c".repeat(32),mcp:"d".repeat(32)},b={gm:"e".repeat(32),player:"f".repeat(32),display:"g".repeat(32),mcp:"h".repeat(32)};
test("MCP scopes, one-use invites, campaign binding and revocation",async()=>{
 const {app}=await makeApp({dbPath:":memory:",origin:"http://localhost",secrets:a,campaigns:[{id:"second",name:"Second",dbPath:":memory:",secrets:b}]});
 const h=(token:string)=>({authorization:"Bearer "+token});
 const post=(path:string,token:string,payload:object)=>app.inject({method:"POST",url:"/api/v1/"+path,headers:h(token),payload});
 const call=(token:string,name:string,args:object)=>app.inject({method:"POST",url:"/mcp",headers:{...h(token),accept:"application/json, text/event-stream"},payload:{jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}}});
 const list=(token:string)=>app.inject({method:"POST",url:"/mcp",headers:{...h(token),accept:"application/json, text/event-stream"},payload:{jsonrpc:"2.0",id:1,method:"tools/list",params:{}}});
 try{
 for(const visibility of ["public","gm"])assert.equal((await post("commands",a.gm,{id:randomUUID(),type:"world.create",entity:{kind:"lore",name:visibility==="gm"?"hidden-secret-123":"visible-lore-123",description:"",visibility}})).statusCode,200);
 assert.equal((await post("mcp-keys",a.player,{name:"bad",scope:"worldbuilder",days:30})).statusCode,403);
 const issue=async(scope:string)=>(await post("mcp-keys",a.gm,{name:scope,scope,days:30})).json();
 const pub=await issue("public-read"),gm=await issue("gm-read"),writer=await issue("worldbuilder");
 assert.ok(!(await list(pub.token)).body.includes("world_draft_create"));assert.ok(!(await list(gm.token)).body.includes("world_draft_create"));assert.ok((await list(writer.token)).body.includes("world_draft_create"));
 assert.ok(!(await list(pub.token)).body.includes("prepare_change"));assert.ok(!(await list(gm.token)).body.includes("prepare_change"));assert.ok((await list(writer.token)).body.includes("prepare_change"));
 const r=await call(pub.token,"world_search",{query:""});assert.ok(r.body.includes("visible-lore-123"));assert.ok(!r.body.includes("hidden-secret-123"));assert.ok((await call(gm.token,"world_search",{query:""})).body.includes("hidden-secret-123"));
 await call(pub.token,"world_draft_create",{kind:"lore",name:"forbidden",description:"",visibility:"public"});
 const session=async(token:string)=>app.inject({url:"/api/v1/session",headers:h(token)});
 assert.equal((await session(pub.token)).statusCode,401);assert.equal((await session(a.gm)).json().snapshot.drafts.length,0);
 assert.equal((await app.inject({method:"DELETE",url:"/api/v1/mcp-keys/"+pub.id,headers:h(b.gm)})).statusCode,404);
 assert.equal((await app.inject({method:"DELETE",url:"/api/v1/mcp-keys/"+pub.id,headers:h(a.gm)})).statusCode,200);assert.equal((await list(pub.token)).statusCode,401);
 const issued=await post("invites",a.gm,{name:"newbie",hours:24});assert.equal(issued.statusCode,201);const code=issued.json().code;
 assert.equal((await post("players",a.gm,{name:"newbie"})).statusCode,409);
 const redeem=()=>app.inject({method:"POST",url:"/api/v1/invites/redeem",payload:{code}});
 const results=await Promise.all([redeem(),redeem()]);assert.deepEqual(results.map(x=>x.statusCode).sort(),[201,404]);
 const redeemed=results.find(x=>x.statusCode===201)!.json();assert.equal((await session(redeemed.token)).json().campaign.id,"main");assert.equal((await session(code)).statusCode,401);
 assert.equal((await session(b.gm)).json().playerIds.includes("player:newbie"),false);
 }finally{await app.close()}
});
test("MCP and invitation expiry enforced",()=>{
 const d=new PlayerDirectory(":memory:",a),now=Date.now;
 try{const key=d.issueMcp("test","gm-read",1),invite=d.issueInvite("test",1);assert.equal(d.authenticateMcp(key.token),"gm-read");assert.ok(d.hasInvite(invite.code));Date.now=()=>now()+2*86400000;assert.equal(d.authenticateMcp(key.token),null);assert.equal(d.hasInvite(invite.code),false);assert.throws(()=>d.redeemInvite(invite.code),/unavailable/)}finally{Date.now=now;d.close()}
});
