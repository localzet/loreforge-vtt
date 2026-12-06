import test from "node:test";
import assert from "node:assert/strict";
import {RealtimeLimits} from "../src/realtime-limits.js";
import {makeApp} from "../src/app.js";
import {io} from "socket.io-client";
import {randomUUID} from "node:crypto";
test("principal allowance is shared, bounded and expires without clock jumps",()=>{
 let now=0;const limit=new RealtimeLimits(()=>now,3,2,2);
 const a=limit.begin("campaign:player")!,b=limit.begin("campaign:player")!;assert.equal(limit.begin("campaign:player"),null);
 a();a();const c=limit.begin("campaign:player")!;c();b();
 assert.equal(limit.begin("campaign:player"),null);
 const other=limit.begin("other:player")!;other();assert.equal(limit.begin("new"),null);
 now=1000;const next=limit.begin("campaign:player")!;next();
 now=62000;assert.ok(limit.begin("new"));
});
test("socket cap applies across the same credential, another principal may connect",{timeout:20000},async()=>{
 const secrets={gm:"g".repeat(32),player:"p".repeat(32),display:"d".repeat(32),mcp:"m".repeat(32)};
 const {app}=await makeApp({dbPath:":memory:",secrets,origin:"http://localhost"});
 const url=await app.listen({host:"127.0.0.1",port:0});
 const sockets:ReturnType<typeof io>[]=[];
 const connect=async(token:string)=>{
  const s=io(url,{auth:{token},autoConnect:false,transports:["websocket"],reconnection:false});sockets.push(s);
  await new Promise<void>((resolve,reject)=>{s.once("snapshot",()=>resolve());s.once("connect_error",reject);s.connect()});return s;
 };
 try{
  for(let i=0;i<6;i++)await connect(secrets.player);
  await assert.rejects(()=>connect(secrets.player),/Connection limit/);
  const gm=await connect(secrets.gm);
  const send=(s:ReturnType<typeof io>)=>new Promise<any>((resolve,reject)=>s.timeout(5000).emit("command",{id:randomUUID(),type:"dice.roll",sides:20,count:1,modifier:0,private:true},(e:Error|null,r:unknown)=>e?reject(e):resolve(r)));
  const results=await Promise.all(Array.from({length:30},(_,i)=>send(sockets[i%6]!)));
  assert.ok(results.some(r=>r.status===429));assert.ok(results.filter(r=>r.ok).length<=20);
  assert.equal((await send(gm)).ok,true);
 }finally{for(const s of sockets)s.disconnect();await app.close()}
});
