import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {performance} from "node:perf_hooks";
import {io} from "socket.io-client";
import type {Socket} from "socket.io-client";
import type {Snapshot,Receipt} from "@loreforge/contracts";
const url=process.env.LOREFORGE_LOAD_URL??"",gm=process.env.LOREFORGE_LOAD_GM_TOKEN??"";
if(!url||!gm||process.env.LOREFORGE_DISPOSABLE_LOAD_TEST!=="yes")throw Error("Run only against a disposable test instance");
const request=async(path:string,token:string,body?:object)=>{
 const r=await fetch(url+path,{headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},...(body?{method:"POST",body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error(path+": HTTP "+r.status);return r.json();
};
const clients:{socket:Socket;id:string;token:string;last?:Snapshot}[]=[];
const latencies:number[]=[],prefix="load"+randomUUID().replaceAll("-","").slice(0,8),n=6,commands=8;
try{
 for(let i=0;i<n;i++){
  const {id,token}=await request("/api/v1/players",gm,{name:prefix+i}) as {id:string;token:string};
  const socket=io(url,{auth:{token},autoConnect:false,transports:["websocket"],reconnection:false,timeout:5000});
  const client={socket,id,token,last:undefined as Snapshot|undefined};clients.push(client);
  socket.on("snapshot",(s:Snapshot)=>{if(!client.last||s.sequence>=client.last.sequence)client.last=s});
 }
 await Promise.all(clients.map(c=>new Promise<void>((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error("No initial snapshot")),10000);
  c.socket.once("snapshot",()=>{clearTimeout(timer);resolve()});c.socket.once("connect_error",e=>{clearTimeout(timer);reject(e)});c.socket.connect();
 })));
 const started=performance.now();
 await Promise.all(clients.map(async c=>{
  for(let i=0;i<commands;i++){
   const command={type:"dice.roll",id:randomUUID(),sides:20,count:1,modifier:0,private:true,label:prefix+" "+i};
   const emit=()=>new Promise<Receipt>((resolve,reject)=>{const at=performance.now();c.socket.timeout(5000).emit("command",command,(err:Error|null,receipt:Receipt|{ok:false;error:string})=>{if(err)return reject(err);if(!receipt?.ok)return reject(Error(receipt?.error??"No receipt"));latencies.push(performance.now()-at);resolve(receipt)})});
   const first=await emit();if(i===0)assert.deepEqual(await emit(),first,"same command must return same receipt");
  }
 }));
 const wallMs=performance.now()-started;
 const gmView=(await request("/api/v1/session",gm)).snapshot as Snapshot;
 const all=gmView.rolls.filter(r=>r.label?.startsWith(prefix));
 assert.equal(all.length,n*commands,"one durable result per command");
 assert.equal(new Set(all.map(r=>r.id)).size,n*commands);
 for(const c of clients){
  const view=(await request("/api/v1/session",c.token)).snapshot as Snapshot;
  const mine=view.rolls.filter(r=>r.label?.startsWith(prefix));assert.equal(mine.length,commands);assert.ok(mine.every(r=>r.by===c.id));
 }
 const ordered=latencies.sort((x,y)=>x-y),p95=ordered[Math.ceil(ordered.length*.95)-1]!;
 console.log(JSON.stringify({clients:n,commands:n*commands,acknowledgements:latencies.length,wallMs:Math.round(wallMs),p95Ms:Math.round(p95),maxMs:Math.round(ordered.at(-1)!)},null,2));
 assert.ok(p95<2500,"local disposable SQLite smoke p95 under 2.5 seconds");
}finally{for(const c of clients)c.socket.disconnect()}
