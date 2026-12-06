import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {io} from "socket.io-client";
import {makeApp} from "../src/app.js";
import {SurrealStore} from "../src/surreal.js";
import {parseCampaigns} from "../src/campaigns.js";
const a={gm:"a".repeat(32),player:"b".repeat(32),display:"c".repeat(32),mcp:"d".repeat(32)},b={gm:"e".repeat(32),player:"f".repeat(32),display:"g".repeat(32),mcp:"h".repeat(32)};
const main={dbPath:":memory:",origin:"http://localhost",secrets:a},extra={id:"second",name:"Second",dbPath:":memory:",secrets:b};
test("isolated campaigns: REST, sockets, access administration and MCP",{timeout:20000},async()=>{
 const {app}=await makeApp({...main,campaigns:[extra]});
 const h=(token:string)=>({authorization:"Bearer "+token});
 const get=async(token:string)=>(await app.inject({url:"/api/v1/session",headers:h(token)})).json();
 const post=(path:string,token:string,payload:object)=>app.inject({method:"POST",url:path,headers:h(token),payload});
 const command=(token:string,payload:object)=>post("/api/v1/commands",token,{id:randomUUID(),...payload});
 try{
 const x=await get(a.gm),y=await get(b.gm);assert.equal(x.campaign.id,"main");assert.equal(y.campaign.id,"second");
 const ent=(await command(a.gm,{type:"world.create",entity:{kind:"lore",name:"Only A",description:"secret",visibility:"public"}})).json().resourceId;
 assert.equal((await get(a.player)).snapshot.entities.length,1);assert.equal((await get(b.gm)).snapshot.entities.length,0);
 assert.equal((await command(b.gm,{type:"world.update",entityId:ent,revision:0,entity:{kind:"lore",name:"Cross",description:"",visibility:"public"}})).statusCode,404);
 const issued=(await post("/api/v1/players",a.gm,{name:"alex"})).json();assert.equal((await get(issued.token)).campaign.id,"main");
 assert.equal((await post("/api/v1/players/player%3Aalex/revoke",b.gm,{})).statusCode,404);
 const second=(await post("/api/v1/players",b.gm,{name:"alex"})).json();assert.equal((await get(second.token)).campaign.id,"second");
 const url=await app.listen({host:"127.0.0.1",port:0});const sa=io(url,{auth:{token:issued.token},autoConnect:false,transports:["websocket"]}),sb=io(url,{auth:{token:second.token},autoConnect:false,transports:["websocket"]});
 const first=(s:typeof sa)=>new Promise<any>((resolve,reject)=>{s.once("snapshot",resolve);s.once("connect_error",reject);s.connect()});
 try{
  const [aa,bb]=await Promise.all([first(sa),first(sb)]);assert.equal(aa.entities.length,1);assert.equal(bb.entities.length,0);
  let leaked=false;sb.on("snapshot",v=>{if(v.entities.some((e:any)=>e.name==="Only A"))leaked=true});
  const update=new Promise<void>(resolve=>sa.once("snapshot",()=>resolve()));
  await command(a.gm,{type:"chat.send",text:"A chat",private:false});await update;
  assert.equal((await get(b.gm)).snapshot.chat.length,0);assert.equal(leaked,false);
  const dis=new Promise<void>(resolve=>sa.once("disconnect",()=>resolve()));
  assert.equal((await post("/api/v1/players/player%3Aalex/revoke",a.gm,{})).statusCode,200);await dis;assert.ok(sb.connected);
 }finally{sa.disconnect();sb.disconnect()}
 const mcp=async(token:string)=>app.inject({method:"POST",url:"/mcp",headers:{...h(token),accept:"application/json, text/event-stream"},payload:{jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"world_search",arguments:{query:"Only A"}}}});
 const ma=await mcp(a.mcp),mb=await mcp(b.mcp);assert.equal(ma.statusCode,200);assert.equal(mb.statusCode,200);assert.ok(ma.body.includes("Only A"));assert.ok(!mb.body.includes("Only A"));
 }finally{await app.close()}
});
test("duplicate campaign credentials rejected",async()=>{
 await assert.rejects(()=>makeApp({...main,campaigns:[{...extra,secrets:{...b,gm:a.gm}}]}),/globally distinct/);
 assert.throws(()=>parseCampaigns('[{"id":"../x"}]'));
});
test("native graph databases isolate campaigns",{skip:!process.env.SURREAL_TEST_URL,timeout:60000},async()=>{
 const cfg={url:process.env.SURREAL_TEST_URL!,username:"root",password:process.env.SURREAL_TEST_PASS!};
 const sa=await SurrealStore.open({...cfg,database:"campaign_test_a"}),sb=await SurrealStore.open({...cfg,database:"campaign_test_b"});
 const gm={id:"gm",role:"gm"} as const;
 try{
 const name=randomUUID();const node=(await sa.command(gm,{id:randomUUID(),type:"world.create",entity:{kind:"lore",name,description:"",visibility:"public"}})).resourceId!;
 assert.ok((await sa.snapshot(gm)).entities.some(e=>e.id===node));assert.ok(!(await sb.snapshot(gm)).entities.some(e=>e.id===node));
 await assert.rejects(()=>sb.neighbors(gm,node),/Entity unavailable/);
 }finally{await sa.close();await sb.close()}
});
