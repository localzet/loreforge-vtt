import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {Store} from "../src/store.js";
import {SurrealStore} from "../src/surreal.js";
import type {Storage} from "../src/domain.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
async function check(s:Storage){
 const command=(data:object,who:typeof gm|typeof p=gm)=>Promise.resolve(s.command(who,{id:randomUUID(),...data}));
 const before=await s.snapshot(gm);
 const draft=await s.createPreparation("Dungeon",{type:"scene.generate",name:"Prepared dungeon",width:20,height:20,seed:42,rooms:3});
 assert.equal((await s.snapshot(gm)).scene.id,before.scene.id);
 assert.equal((await s.snapshot(p)).preparations.length,0);
 await assert.rejects(async()=>command({type:"preparation.approve",proposalId:draft.id},p),/GM only/);
 const cmd={id:randomUUID(),type:"preparation.approve",proposalId:draft.id};
 const receipt=await s.command(gm,cmd);
 assert.deepEqual(await s.command(gm,cmd),receipt);
 assert.equal((await s.snapshot(gm)).scene.name,"Prepared dungeon");
 assert.equal((await s.snapshot(gm)).preparations.some(d=>d.id===draft.id),false);
 const next=await s.createPreparation("Another",{type:"scene.generate",name:"Discarded",width:20,height:20,seed:8,rooms:2});
 await command({type:"preparation.discard",proposalId:next.id});
 await assert.rejects(async()=>command({type:"preparation.approve",proposalId:next.id}),/not found/);
}
test("GM reviews typed preparation changes",async()=>{const s=new Store(":memory:");try{await check(s)}finally{s.close()}});
test("SurrealDB preparation transaction",{skip:!process.env.SURREAL_TEST_URL},async()=>{const s=await SurrealStore.open({url:process.env.SURREAL_TEST_URL!,username:"root",password:process.env.SURREAL_TEST_PASS!});try{await check(s)}finally{await s.close()}});
