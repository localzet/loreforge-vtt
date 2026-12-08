import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {setTimeout as delay} from "node:timers/promises";
import {empty,applyCommand} from "../src/domain.js";
import {makeApp} from "../src/app.js";
import type {Command} from "@loreforge/contracts";
const gm={id:"gm",role:"gm"} as const;
const track=(durationMs?:number)=>({assetId:randomUUID(),name:"Track",mime:"audio/wav" as const,bytes:46,...(durationMs?{durationMs}:{})});
test("automatic progression rechecks generation, elapsed time, pause, revision and playlist boundary",()=>{
 const s=empty(),first=track(10000),second=track(10000),unknown=track();
 const run=(c:Omit<Extract<Command,{type:"media.playlist.advance"}>,"id">)=>applyCommand(s,gm,{...c,id:randomUUID()});
 s.audioTracks=[first,second,unknown];
 const list={id:randomUUID(),revision:0,name:"Auto",trackIds:[first.assetId,second.assetId]};
 s.audioPlaylists=[list];
 const start=(index=0)=>applyCommand(s,gm,{type:"media.playlist.start",id:randomUUID(),playlistId:list.id,revision:list.revision,index,auto:true});
 const generation=start()!;
 assert.throws(()=>run({type:"media.playlist.advance",generation}),/not due/);
 s.audioPlayback!.startedAt=Date.now()-20000;
 applyCommand(s,gm,{type:"media.pause",id:randomUUID(),generation});
 assert.throws(()=>run({type:"media.playlist.advance",generation}),/changed/);
 applyCommand(s,gm,{type:"media.resume",id:randomUUID(),generation});
 const next=run({type:"media.playlist.advance",generation})!;
 assert.equal(s.audioPlayback!.assetId,second.assetId);assert.notEqual(next,generation);
 assert.throws(()=>run({type:"media.playlist.advance",generation}),/changed/);
 s.audioPlayback!.startedAt=Date.now()-20000;
 run({type:"media.playlist.advance",generation:next});assert.equal(s.audioPlayback,null);
 const other=start()!;
 applyCommand(s,gm,{type:"media.playlist.save",id:randomUUID(),playlistId:list.id,revision:0,playlist:{name:"Changed",trackIds:[first.assetId,unknown.assetId]}});
 assert.throws(()=>run({type:"media.playlist.advance",generation:other}),/changed/);
 assert.throws(()=>applyCommand(s,gm,{type:"media.playlist.start",id:randomUUID(),playlistId:list.id,revision:1,index:0,auto:true}),/verified durations/);
});
function wav(ms:number){
 const size=16*ms,b=Buffer.alloc(44+size);
 b.write("RIFF",0);b.writeUInt32LE(36+size,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(size,40);return b;
}
test("server advances uploaded playlist with no connected clients and denies client advance commands",{timeout:20000},async()=>{
 const root=mkdtempSync(join(tmpdir(),"lf-auto-")),secrets={gm:"a".repeat(32),player:"b".repeat(32),display:"c".repeat(32),mcp:"d".repeat(32)};
 const {app}=await makeApp({dbPath:":memory:",assetRoot:root,origin:"http://localhost",secrets});
 const h=(token:string)=>({authorization:"Bearer "+token});
 const cmd=(data:object,token=secrets.gm)=>app.inject({method:"POST",url:"/api/v1/commands",headers:h(token),payload:{id:randomUUID(),...data}});
 const session=async(token=secrets.gm)=>(await app.inject({url:"/api/v1/session",headers:h(token)})).json().snapshot;
 const until=async(check:()=>Promise<boolean>)=>{for(let i=0;i<80;i++){if(await check())return;await delay(100)}assert.fail("Automatic transition not observed")};
 try{
  const ids:string[]=[];
  for(const ms of [1500,3000]){
   const r=await app.inject({method:"POST",url:"/api/v1/media",headers:{...h(secrets.gm),"content-type":"audio/wav","x-track-name":"Track"},payload:wav(ms)});
   assert.equal(r.statusCode,201,r.body);ids.push(r.json().assetId);
  }
  assert.deepEqual((await session()).audioTracks.map((t:{durationMs:number})=>t.durationMs),[1500,3000]);
  const saved=await cmd({type:"media.playlist.save",playlist:{name:"Auto",trackIds:ids}});assert.equal(saved.statusCode,200);
  const started=await cmd({type:"media.playlist.start",playlistId:saved.json().resourceId,revision:0,index:0,auto:true});assert.equal(started.statusCode,200);
  const generation=started.json().resourceId;
  assert.equal((await cmd({type:"media.playlist.advance",generation})).statusCode,403);
  assert.equal((await cmd({type:"media.playlist.advance",generation},secrets.player)).statusCode,403);
  assert.equal((await cmd({type:"media.pause",generation})).statusCode,200);
  await delay(1800);assert.equal((await session()).audioPlayback.generation,generation);
  assert.equal((await cmd({type:"media.resume",generation})).statusCode,200);
  await until(async()=> (await session()).audioPlayback?.assetId===ids[1]);
  const projected=await session(secrets.player);assert.equal(projected.audioPlayback.playlist,undefined);assert.equal(projected.audioTracks.length,1);assert.equal(projected.audioTracks[0].assetId,ids[1]);
  await until(async()=> (await session()).audioPlayback===null);
  assert.equal((await session(secrets.player)).audioTracks.length,0);
 }finally{await app.close();rmSync(root,{recursive:true,force:true})}
});
