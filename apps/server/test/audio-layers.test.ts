import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {makeApp} from "../src/app.js";
test("three independent audio channels preserve permissions, generations and asset access",{timeout:20000},async()=>{
 const root=mkdtempSync(join(tmpdir(),"lf-layers-")),secrets={gm:"a".repeat(32),player:"b".repeat(32),display:"c".repeat(32),mcp:"d".repeat(32)};
 const {app}=await makeApp({dbPath:":memory:",assetRoot:root,origin:"http://localhost",secrets});
 const h=(token:string)=>({authorization:"Bearer "+token});
 const cmd=(data:object,token=secrets.gm)=>app.inject({method:"POST",url:"/api/v1/commands",headers:h(token),payload:{id:randomUUID(),...data}});
 const session=async(token=secrets.gm)=>(await app.inject({url:"/api/v1/session",headers:h(token)})).json().snapshot;
 const read=(id:string,token=secrets.player)=>app.inject({url:"/api/v1/media/"+id,headers:h(token)});
 const wav=Buffer.alloc(46);wav.write("RIFF",0);wav.writeUInt32LE(38,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(2,40);
 try{
  const ids:string[]=[];
  for(const name of ["Music","Rain","Effect","Private"]){
   const r=await app.inject({method:"POST",url:"/api/v1/media",headers:{...h(secrets.gm),"content-type":"audio/wav","x-track-name":name},payload:wav});
   assert.equal(r.statusCode,201,r.body);ids.push(r.json().assetId);
  }
  const play=async(assetId:string,channel?:string)=>{const r=await cmd({type:"media.play",assetId,loop:true,...(channel?{channel}:{})});assert.equal(r.statusCode,200,r.body);return r.json().resourceId};
  const music=await play(ids[0]!),rain=await play(ids[1]!,"ambience"),effect=await play(ids[2]!,"effects");
  const p=await session(secrets.player);
  assert.equal(p.audioPlayback.generation,music);assert.equal(p.audioChannels.ambience.generation,rain);assert.equal(p.audioChannels.effects.generation,effect);
  assert.deepEqual(new Set(p.audioTracks.map((t:{assetId:string})=>t.assetId)),new Set(ids.slice(0,3)));
  for(const id of ids.slice(0,3))assert.equal((await read(id)).statusCode,200);
  assert.equal((await read(ids[3]!)).statusCode,404);
  assert.equal((await session(secrets.display)).audioTracks.length,3);
  assert.equal((await cmd({type:"media.stop",channel:"effects",generation:effect},secrets.player)).statusCode,403);
  assert.equal((await cmd({type:"media.pause",channel:"ambience",generation:music})).statusCode,409);
  assert.equal((await cmd({type:"media.pause",channel:"ambience",generation:rain})).statusCode,200);
  const paused=await session();assert.equal(paused.audioChannels.ambience.paused,true);assert.equal(paused.audioPlayback.paused,false);assert.equal(paused.audioChannels.effects.paused,false);
  const replacement=await play(ids[1]!,"effects");assert.notEqual(replacement,effect);
  assert.equal((await cmd({type:"media.stop",channel:"effects",generation:effect})).statusCode,409);
  assert.equal((await read(ids[2]!)).statusCode,404);
  assert.equal((await cmd({type:"media.stop",channel:"ambience",generation:rain})).statusCode,200);
  assert.equal((await read(ids[1]!)).statusCode,200);
  assert.equal((await cmd({type:"media.remove",assetId:ids[1]!})).statusCode,200);
  const last=await session(secrets.player);assert.equal(last.audioChannels.effects,undefined);assert.equal(last.audioPlayback.generation,music);
  assert.equal((await read(ids[1]!)).statusCode,404);
  assert.equal((await cmd({type:"media.stop",generation:music})).statusCode,200);
  assert.deepEqual((await session(secrets.player)).audioTracks,[]);
 }finally{await app.close();rmSync(root,{recursive:true,force:true})}
});
