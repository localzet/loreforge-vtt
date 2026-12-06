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
