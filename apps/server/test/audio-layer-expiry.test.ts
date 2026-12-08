import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {setTimeout as delay} from "node:timers/promises";
import {empty,applyCommand} from "../src/domain.js";
import {makeApp} from "../src/app.js";
const gm={id:"gm",role:"gm"} as const;
test("expiry revalidates the channel, generation, duration, pause and loop",()=>{
 const s=empty(),assetId=randomUUID();
 s.audioTracks=[{assetId,name:"Effect",mime:"audio/wav",bytes:46,durationMs:10000}];
 const play=(loop=false)=>applyCommand(s,gm,{type:"media.play",id:randomUUID(),assetId,loop,channel:"effects"})!;
 const expire=(generation:string)=>applyCommand(s,gm,{type:"media.layer.expire",id:randomUUID(),generation,channel:"effects"});
 const generation=play();assert.throws(()=>expire(generation),/not due/);
 s.audioChannels!.effects!.startedAt=Date.now()-20000;
 applyCommand(s,gm,{type:"media.pause",id:randomUUID(),generation,channel:"effects"});
 assert.throws(()=>expire(generation),/changed/);
 applyCommand(s,gm,{type:"media.resume",id:randomUUID(),generation,channel:"effects"});
 const loop=play(true);s.audioChannels!.effects!.startedAt=Date.now()-20000;
 assert.throws(()=>expire(generation),/changed/);assert.throws(()=>expire(loop),/changed/);
 const latest=play();s.audioChannels!.effects!.startedAt=Date.now()-20000;
 expire(latest);assert.equal(s.audioChannels!.effects,undefined);
});
function wav(ms:number){
 const size=16*ms,b=Buffer.alloc(44+size);
 b.write("RIFF",0);b.writeUInt32LE(36+size,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(size,40);return b;
}
test("unattended expiry keeps looping ambience and automatic music independent",{timeout:20000},async()=>{
 const root=mkdtempSync(join(tmpdir(),"lf-expiry-")),secrets={gm:"a".repeat(32),player:"b".repeat(32),display:"c".repeat(32),mcp:"d".repeat(32)};
 const {app}=await makeApp({dbPath:":memory:",assetRoot:root,origin:"http://localhost",secrets});
 const h=(token:string)=>({authorization:"Bearer "+token});
 const cmd=(data:object,token=secrets.gm)=>app.inject({method:"POST",url:"/api/v1/commands",headers:h(token),payload:{id:randomUUID(),...data}});
 const session=async(token=secrets.gm)=>(await app.inject({url:"/api/v1/session",headers:h(token)})).json().snapshot;
 const until=async(check:()=>Promise<boolean>)=>{for(let i=0;i<80;i++){if(await check())return;await delay(100)}assert.fail("Expected transition not observed")};
 try{
  const ids:string[]=[];
  for(const ms of [1500,10000,1500]){
   const r=await app.inject({method:"POST",url:"/api/v1/media",headers:{...h(secrets.gm),"content-type":"audio/wav","x-track-name":"Track"},payload:wav(ms)});
   assert.equal(r.statusCode,201,r.body);ids.push(r.json().assetId);
  }
  const saved=await cmd({type:"media.playlist.save",playlist:{name:"Auto",trackIds:ids.slice(0,2)}});assert.equal(saved.statusCode,200);
  const started=await cmd({type:"media.playlist.start",playlistId:saved.json().resourceId,revision:0,index:0,auto:true});assert.equal(started.statusCode,200);
  const rain=await cmd({type:"media.play",assetId:ids[1],channel:"ambience",loop:true});assert.equal(rain.statusCode,200);
  const effect=await cmd({type:"media.play",assetId:ids[2],channel:"effects",loop:false});assert.equal(effect.statusCode,200);
  const generation=effect.json().resourceId;
  assert.equal((await cmd({type:"media.layer.expire",channel:"effects",generation})).statusCode,403);
  assert.equal((await cmd({type:"media.layer.expire",channel:"effects",generation},secrets.player)).statusCode,403);
  assert.equal((await cmd({type:"media.pause",channel:"effects",generation})).statusCode,200);
  await until(async()=> (await session()).audioPlayback?.assetId===ids[1]);
  const paused=await session();assert.equal(paused.audioChannels.effects.generation,generation);assert.equal(paused.audioChannels.effects.paused,true);
  assert.equal((await cmd({type:"media.resume",channel:"effects",generation})).statusCode,200);
  await until(async()=>!(await session()).audioChannels?.effects);
  const p=await session(secrets.player);
  assert.equal(p.audioChannels.ambience.generation,rain.json().resourceId);
  assert.equal(p.audioPlayback.assetId,ids[1]);assert.deepEqual(p.audioTracks.map((t:{assetId:string})=>t.assetId),[ids[1]]);
  assert.equal((await app.inject({url:"/api/v1/media/"+ids[2],headers:h(secrets.player)})).statusCode,404);
 }finally{await app.close();rmSync(root,{recursive:true,force:true})}
});
