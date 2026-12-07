import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {SurrealStore} from "../src/surreal.js";
const gm={id:"gm",role:"gm"} as const,player={id:"player",role:"player"} as const;
test("real SurrealDB transaction, native graph, authorization and durable receipt",{skip:!process.env.SURREAL_TEST_URL,timeout:60000},async()=>{
 const cfg={url:process.env.SURREAL_TEST_URL!,username:"root",password:process.env.SURREAL_TEST_PASS!};
 let store=await SurrealStore.open(cfg);
 try{
  const a=(await store.command(gm,{type:"world.create",id:randomUUID(),entity:{kind:"deity",name:"Public deity",description:"",visibility:"public"}})).resourceId!;
  const b=(await store.command(gm,{type:"world.create",id:randomUUID(),entity:{kind:"npc",name:"Secret follower",description:"",visibility:"gm"}})).resourceId!;
  const c=(await store.command(gm,{type:"world.create",id:randomUUID(),entity:{kind:"npc",name:"Public follower",description:"",visibility:"public"}})).resourceId!;
  const link={type:"world.link",id:randomUUID(),relation:{from:a,to:b,label:"knows",visibility:"public"}};
  const receipt=await store.command(gm,link);assert.deepEqual(await store.command(gm,link),receipt);
  await store.command(gm,{type:"world.link",id:randomUUID(),relation:{from:a,to:c,label:"knows",visibility:"public"}});
  const gmGraph=await store.neighbors(gm,a);assert.equal(gmGraph.relations.length,2);
  const publicGraph=await store.neighbors(player,a);assert.equal(publicGraph.relations.length,1);assert.ok(!publicGraph.entities.some(e=>e.id===b));
  await store.close();store=await SurrealStore.open(cfg);
  assert.deepEqual(await store.command(gm,link),receipt);assert.equal((await store.neighbors(gm,a)).relations.length,2);
 }finally{await store.close()}
});

test("individual fog memory survives SurrealDB reopen without sharing explored cells",{skip:!process.env.SURREAL_TEST_URL,timeout:60000},async()=>{
 const cfg={url:process.env.SURREAL_TEST_URL!,username:"root",password:process.env.SURREAL_TEST_PASS!,database:"fog_"+randomUUID().replaceAll("-","")};
 const alice={id:"player:alice",role:"player"} as const,bob={id:"player:bob",role:"player"} as const;
 let store=await SurrealStore.open(cfg);
 const cmd=(data:object,p:typeof gm|typeof alice|typeof bob=gm)=>store.command(p,{id:randomUUID(),...data});
 const at=(cells:{x:number;y:number}[],x:number,y:number)=>cells.some(c=>c.x===x&&c.y===y);
 try{
 const sceneId=(await store.snapshot(gm)).scene.id;
 const a=(await cmd({type:"token.create",sceneId,token:{name:"Alice",owner:alice.id,hidden:false,x:1,y:1}})).resourceId!;
 await cmd({type:"token.create",sceneId,token:{name:"Bob",owner:bob.id,hidden:false,x:17,y:1}});
 await cmd({type:"fog.configure",sceneId,enabled:true,visionRadius:2});
 await cmd({type:"fog.visionMode",sceneId,mode:"individual"});
 await cmd({type:"token.move",sceneId,tokenId:a,revision:0,x:3,y:1},alice);
 await cmd({type:"token.move",sceneId,tokenId:a,revision:1,x:5,y:1},alice);
 await store.close();store=await SurrealStore.open(cfg);
 const av=await store.snapshot(alice),bv=await store.snapshot(bob);
 assert.ok(at(av.explored,1,1));assert.equal(at(av.visible,1,1),false);
 assert.equal(at(av.explored,17,1),false);assert.equal(at(bv.explored,1,1),false);
 assert.equal("individualExplored" in av,false);assert.equal("individualExplored" in bv,false);
 }finally{await store.close()}
});
