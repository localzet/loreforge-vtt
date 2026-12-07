import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {performance} from "node:perf_hooks";
import {io} from "socket.io-client";
import type {Socket} from "socket.io-client";
import type {Snapshot,Receipt} from "@loreforge/contracts";
const url=process.env.LOREFORGE_LOAD_URL??"",gm=process.env.LOREFORGE_LOAD_GM_TOKEN??"",scale=process.env.LOREFORGE_LOAD_SCALE==="yes";
if(!url||!gm||process.env.LOREFORGE_DISPOSABLE_LOAD_TEST!=="yes")throw Error("Run only against a disposable test instance");
const origin=new URL(url);if(origin.protocol!=="http:"||!["127.0.0.1","localhost","[::1]"].includes(origin.hostname)||origin.pathname!=="/"||origin.username||origin.password||origin.search||origin.hash)throw Error("Load test requires a bare HTTP loopback origin");
const request=async(path:string,token:string,body?:object)=>{
 const r=await fetch(url+path,{headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},...(body?{method:"POST",body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error(path+": HTTP "+r.status);return r.json();
};
const clients:{socket:Socket;id:string;token:string;last?:Snapshot}[]=[];
const latencies:number[]=[],prefix="load"+randomUUID().replaceAll("-","").slice(0,8),n=scale?16:6,commands=8;
const gmCommand=(body:object)=>request("/api/v1/commands",gm,{id:randomUUID(),...body});
let sceneId="";const positions=new Map<string,{x:number;y:number}>();const secretIds=new Set<string>();
try{
 if(scale){
  sceneId=(await gmCommand({type:"scene.create",name:"Disposable scale map",width:60,height:60})).resourceId;
  assert.ok(sceneId);
  await gmCommand({type:"fog.configure",sceneId,enabled:true,visionRadius:5});
  await gmCommand({type:"fog.visionMode",sceneId,mode:"individual"});
  const pairs=[];
  for(let i=0;i<16;i++){
   const a=(await gmCommand({type:"world.create",entity:{kind:"lore",name:prefix+" public "+i,description:"Synthetic public lore",visibility:"public"}})).resourceId;
   const b=(await gmCommand({type:"world.create",entity:{kind:"lore",name:prefix+" secret "+i,description:"Synthetic private lore",visibility:"gm"}})).resourceId;
   secretIds.add(b);pairs.push([a,b]);
  }
  for(const [a,b] of pairs)await gmCommand({type:"world.link",relation:{from:a,to:b,label:"synthetic",visibility:"public"}});
 }
 for(let i=0;i<n;i++){
  const {id,token}=await request("/api/v1/players",gm,{name:prefix+i}) as {id:string;token:string};
  if(scale){const pos={x:5+(i%4)*15,y:5+Math.floor(i/4)*15};positions.set(id,pos);await gmCommand({type:"token.create",sceneId,token:{name:prefix+" "+i,owner:id,hidden:false,...pos}})}
  const socket=io(url,{auth:{token},autoConnect:false,transports:["websocket"],reconnection:false,timeout:5000});
  const client={socket,id,token,last:undefined as Snapshot|undefined};clients.push(client);
  socket.on("snapshot",(s:Snapshot)=>{if(!client.last||s.sequence>=client.last.sequence)client.last=s});
 }
 const connect=async(c:typeof clients[number])=>new Promise<void>((resolve,reject)=>{
  const finish=(error?:Error)=>{clearTimeout(timer);c.socket.off("snapshot",onSnapshot);c.socket.off("connect_error",onError);if(error)reject(error);else resolve()};
  const onSnapshot=()=>finish(),onError=(e:Error)=>finish(e);
  const timer=setTimeout(()=>finish(Error("No initial snapshot")),15000);
  c.socket.once("snapshot",onSnapshot);c.socket.once("connect_error",onError);c.socket.connect();
 });
 await Promise.all(clients.map(connect));
 const checkPrivate=(c:typeof clients[number],view:Snapshot)=>{
  if(!scale)return;
  assert.equal(view.scene.id,sceneId);assert.equal(view.scene.width,60);assert.equal(view.scene.height,60);
  assert.ok(!view.entities.some(e=>secretIds.has(e.id)));
  assert.ok(!view.relations.some(e=>secretIds.has(e.from)||secretIds.has(e.to)));
  const pos=positions.get(c.id)!;
  assert.ok(view.visible.some(v=>v.x===pos.x&&v.y===pos.y));
  assert.equal(view.tokens.filter(t=>t.name.startsWith(prefix)).length,1);
  assert.ok(view.tokens.every(t=>!t.name.startsWith(prefix)||t.owner===c.id));
  assert.ok(view.explored.every(v=>Math.hypot(v.x-pos.x,v.y-pos.y)<=5));
 };
 for(const c of clients)checkPrivate(c,c.last!);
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
  const mine=view.rolls.filter(r=>r.label?.startsWith(prefix));assert.equal(mine.length,commands);assert.ok(mine.every(r=>r.by===c.id));checkPrivate(c,view);
 }
 let reconnectMs=0;
 if(scale){
  for(const c of clients){c.socket.disconnect();c.last=undefined}
  // Mutate while clients are offline and verify a fresh authorized snapshot
  // on reconnect. No reliance on a transient broadcast or browser cache.
  const marker=(await gmCommand({type:"world.create",entity:{kind:"lore",name:prefix+" reconnect",description:"Offline update",visibility:"public"}})).resourceId;
  await Promise.all(clients.map(c=>request("/api/v1/commands",c.token,{type:"dice.roll",id:randomUUID(),sides:20,count:1,modifier:0,private:true,label:prefix+" reconnect"})));
  const at=performance.now();await Promise.all(clients.map(connect));reconnectMs=performance.now()-at;
  for(const c of clients){
   const view=c.last!;checkPrivate(c,view);assert.ok(view.entities.some(e=>e.id===marker));
   const mine=view.rolls.filter(r=>r.label?.startsWith(prefix));assert.equal(mine.length,commands+1);assert.ok(mine.every(r=>r.by===c.id));
  }
  assert.ok(reconnectMs<15000,"all 16 clients reconnect within 15 seconds");
 }
 const ordered=latencies.sort((x,y)=>x-y),p95=ordered[Math.ceil(ordered.length*.95)-1]!;
 console.log(JSON.stringify({mode:scale?"scale":"smoke",clients:n,commands:n*commands,acknowledgements:latencies.length,wallMs:Math.round(wallMs),p95Ms:Math.round(p95),maxMs:Math.round(ordered.at(-1)!),...(scale?{reconnectMs:Math.round(reconnectMs),map:"60x60",lore:33,relations:16}:{})},null,2));
 assert.ok(p95<(scale?5000:2500),"disposable local acknowledgement p95 within configured bound");
}finally{for(const c of clients)c.socket.disconnect()}
