import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {io} from "socket.io-client";
import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {StreamableHTTPClientTransport} from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {makeApp} from "../src/app.js";
import type {Snapshot} from "@loreforge/contracts";
const secrets={gm:"g".repeat(32),player:"p".repeat(32),display:"d".repeat(32),mcp:"m".repeat(32)};
test("HTTP authorization, socket isolation, MCP draft review",{timeout:20000},async()=>{
 const {app}=await makeApp({dbPath:":memory:",secrets,origin:"http://localhost"});
 const url=await app.listen({host:"127.0.0.1",port:0});
 const player=io(url,{auth:{token:secrets.player},autoConnect:false,transports:["websocket"]});
 const client=new Client({name:"integration",version:"1"});
 try{
  assert.equal((await app.inject({url:"/api/v1/session"})).statusCode,401);
  assert.equal((await app.inject({url:"/api/v1/session",headers:{authorization:"Bearer "+secrets.mcp}})).statusCode,401);
  const initial=new Promise<Snapshot>((resolve,reject)=>{player.once("snapshot",resolve);player.once("connect_error",reject)});player.connect();await initial;
  const command=(payload:unknown)=>app.inject({method:"POST",url:"/api/v1/commands",headers:{authorization:"Bearer "+secrets.gm},payload:payload as object});
  const update=new Promise<Snapshot>(resolve=>player.once("snapshot",resolve));
  assert.equal((await command({type:"token.create",id:randomUUID(),token:{name:"secret",owner:"gm",hidden:true,x:0,y:0}})).statusCode,200);
  assert.equal((await update).tokens.length,0);
  await client.connect(new StreamableHTTPClientTransport(new URL(url+"/mcp"),{requestInit:{headers:{Authorization:"Bearer "+secrets.mcp}}}));
  const listed=await client.listTools();assert.ok(listed.tools.some(t=>t.name==="world_draft_create"));
  const result=await client.callTool({name:"world_draft_create",arguments:{kind:"deity",name:"Test deity",description:"Lore",visibility:"gm"}});
  assert.notEqual(result.isError,true);
  const session=await app.inject({url:"/api/v1/session",headers:{authorization:"Bearer "+secrets.gm}});
  const snap=session.json().snapshot as Snapshot;assert.equal(snap.drafts.length,1);
  assert.equal((await command({type:"draft.approve",id:randomUUID(),draftId:snap.drafts[0]!.id})).statusCode,200);
  const prepared=await client.callTool({name:"prepare_change",arguments:{title:"Test dungeon",action:{type:"scene.generate",name:"Prepared dungeon",width:20,height:20,seed:42,rooms:3}}});
  assert.notEqual(prepared.isError,true);
  const review=(await app.inject({url:"/api/v1/session",headers:{authorization:"Bearer "+secrets.gm}})).json().snapshot as Snapshot;
  assert.equal(review.preparations.length,1);assert.notEqual(review.scene.name,"Prepared dungeon");
  assert.equal((await command({type:"preparation.approve",id:randomUUID(),proposalId:review.preparations[0]!.id})).statusCode,200);
  const view=await app.inject({url:"/api/v1/session",headers:{authorization:"Bearer "+secrets.player}});
  assert.equal(view.json().snapshot.entities.length,0);
 }finally{player.disconnect();await client.close();await app.close()}
});
