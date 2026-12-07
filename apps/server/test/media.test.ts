import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {existsSync,mkdtempSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {exportCampaign,importCampaign,validateArchive} from "../src/campaign-archive.js";
import {AssetStore} from "../src/assets.js";
import {Store} from "../src/store.js";
import {makeApp} from "../src/app.js";
const a={gm:"a".repeat(32),player:"b".repeat(32),display:"c".repeat(32),mcp:"d".repeat(32)},b={gm:"e".repeat(32),player:"f".repeat(32),display:"g".repeat(32),mcp:"h".repeat(32)};
test("authenticated media upload, active-track projection, campaign boundaries, playback commands",{timeout:20000},async()=>{
 const root=mkdtempSync(join(tmpdir(),"lf-media-"));
 const {app}=await makeApp({dbPath:":memory:",assetRoot:join(root,"a"),origin:"http://localhost",secrets:a,campaigns:[{id:"second",name:"Second",dbPath:":memory:",assetRoot:join(root,"b"),secrets:b}]});
 const h=(token:string)=>({authorization:"Bearer "+token});
 const wav=Buffer.alloc(46);wav.write("RIFF",0);wav.writeUInt32LE(38,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(2,40);
 const upload=(token:string,payload:Buffer=wav)=>app.inject({method:"POST",url:"/api/v1/media",headers:{...h(token),"content-type":"audio/wav","x-track-name":"Ambience"},payload});
 const session=async(token:string)=>(await app.inject({url:"/api/v1/session",headers:h(token)})).json().snapshot;
 const command=(token:string,data:object)=>app.inject({method:"POST",url:"/api/v1/commands",headers:h(token),payload:{id:randomUUID(),...data}});
 try{
 assert.equal((await upload(a.player)).statusCode,403);
 assert.equal((await upload(a.gm,Buffer.from("invalid"))).statusCode,400);
 const saved=await upload(a.gm);assert.equal(saved.statusCode,201,saved.body);const assetId=saved.json().assetId;
 const read=(token:string)=>app.inject({url:"/api/v1/media/"+assetId,headers:h(token)});
 assert.equal((await read(a.player)).statusCode,404);assert.equal((await read(b.gm)).statusCode,404);
 assert.equal((await session(a.player)).audioTracks.length,0);
 assert.equal((await command(a.player,{type:"media.play",assetId,loop:true})).statusCode,403);
 assert.equal((await command(a.gm,{type:"media.play",assetId,loop:true})).statusCode,200);
 const state=await session(a.player);assert.equal(state.audioTracks[0].assetId,assetId);assert.equal(state.audioPlayback.loop,true);assert.equal((await read(a.player)).statusCode,200);
 assert.equal((await read(b.player)).statusCode,404);
 const generation=state.audioPlayback.generation;
 assert.equal((await command(a.gm,{type:"media.pause",generation})).statusCode,200);assert.equal((await session(a.player)).audioPlayback.paused,true);
 assert.equal((await command(a.gm,{type:"media.resume",generation})).statusCode,200);assert.equal((await session(a.player)).audioPlayback.paused,false);
 assert.equal((await command(a.gm,{type:"media.stop",generation})).statusCode,200);assert.equal((await read(a.player)).statusCode,404);
 assert.equal((await command(a.gm,{type:"media.add",track:{assetId:randomUUID(),name:"Forged",mime:"audio/wav",bytes:46}})).statusCode,403);
 assert.equal((await command(a.player,{type:"media.rename",assetId,name:"No"})).statusCode,403);
 assert.equal((await command(b.gm,{type:"media.rename",assetId,name:"No"})).statusCode,404);
 assert.equal((await command(a.gm,{type:"media.rename",assetId,name:"   "})).statusCode,400);
 assert.equal((await command(a.gm,{type:"media.rename",assetId,name:"  New ambience  "})).statusCode,200);
 assert.equal((await session(a.gm)).audioTracks[0].name,"New ambience");
 assert.equal((await command(a.gm,{type:"media.play",assetId,loop:true})).statusCode,200);
 assert.equal((await command(a.player,{type:"media.remove",assetId})).statusCode,403);
 assert.equal((await command(b.gm,{type:"media.remove",assetId})).statusCode,404);
 assert.equal(existsSync(join(root,"a",assetId+".audio")),true);
 const payload={id:randomUUID(),type:"media.remove",assetId};
 const remove=()=>app.inject({method:"POST",url:"/api/v1/commands",headers:h(a.gm),payload});
 const first=await remove();assert.equal(first.statusCode,200);assert.deepEqual((await remove()).json(),first.json());
 assert.equal((await session(a.gm)).audioTracks.length,0);assert.equal((await session(a.player)).audioPlayback,null);
 assert.equal((await read(a.gm)).statusCode,404);assert.equal(existsSync(join(root,"a",assetId+".audio")),false);
 assert.equal((await command(a.gm,{type:"media.play",assetId,loop:true})).statusCode,404);
 assert.equal((await upload(a.gm)).statusCode,201);
 }finally{await app.close();rmSync(root,{recursive:true,force:true})}
});

test("portable audio archive validates checksum and restores without starting playback",async()=>{
 const root=mkdtempSync(join(tmpdir(),"lf-media-archive-")),source=new Store(":memory:"),dest=new Store(":memory:");
 const assets=new AssetStore(join(root,"source")),target=new AssetStore(join(root,"target")),gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
 const wav=Buffer.alloc(46);wav.write("RIFF",0);wav.writeUInt32LE(38,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(2,40);
 try{
 const assetId=assets.putAudio(wav,"audio/wav");
 source.command(gm,{id:randomUUID(),type:"media.add",track:{assetId,name:"Ambience",mime:"audio/wav",bytes:wav.length}});
 source.command(gm,{id:randomUUID(),type:"media.play",assetId,loop:true});
 const archive=await exportCampaign(source,assets,gm,"Audio campaign");
 assert.equal(archive.audio.length,1);
 const broken=structuredClone(archive);broken.audio[0]!.sha256="0".repeat(64);assert.throws(()=>validateArchive(broken),/checksum/);
 await importCampaign(dest,target,gm,archive);const restored=dest.snapshot(gm);
 assert.equal(restored.audioTracks?.length,1);assert.equal(restored.audioPlayback,null);assert.equal(dest.snapshot(p).audioTracks?.length,0);
 assert.deepEqual(target.getAudio(restored.audioTracks![0]!.assetId).bytes,wav);
 }finally{source.close();dest.close();rmSync(root,{recursive:true,force:true})}
});
