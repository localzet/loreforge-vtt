import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {Store} from "../src/store.js";
import {SurrealStore} from "../src/surreal.js";
import type {Storage} from "../src/domain.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
async function check(s:Storage){
 const command=(data:object,who:typeof gm|typeof p=gm)=>Promise.resolve(s.command(who,{id:randomUUID(),...data}));
 const entity={kind:"deity" as const,name:"Original deity",description:"Original canon",visibility:"public" as const};
 const entityId=(await command({type:"world.create",entity})).resourceId!;
 const first=await s.createDraft({...entity,description:"First proposal"},{entityId,revision:0});
 const second=await s.createDraft({...entity,description:"Second proposal"},{entityId,revision:0});
 assert.equal((await s.snapshot(p)).drafts.length,0);
 assert.equal((await s.snapshot(gm)).entities.find(e=>e.id===entityId)?.description,"Original canon");
 await assert.rejects(async()=>command({type:"draft.approve",draftId:first.id},p),/GM only/);
 const cmd={id:randomUUID(),type:"draft.approve",draftId:first.id};const receipt=await s.command(gm,cmd);
 assert.equal(receipt.resourceId,entityId);assert.deepEqual(await s.command(gm,cmd),receipt);
 assert.equal((await s.snapshot(gm)).entities.find(e=>e.id===entityId)?.revision,1);
 assert.equal((await s.snapshot(p)).entities.find(e=>e.id===entityId)?.description,"First proposal");
 await assert.rejects(async()=>command({type:"draft.approve",draftId:second.id}),/Draft target changed/);
 await assert.rejects(async()=>s.createDraft(entity,{entityId,revision:0}),/stale/);
 await command({type:"draft.discard",draftId:second.id});
 const neighbor=(await command({type:"world.create",entity:{...entity,name:"Follower"}})).resourceId!;
 await command({type:"world.link",relation:{from:entityId,to:neighbor,label:"knows",visibility:"public"}});
 assert.equal((await s.neighbors(p,entityId)).relations.length,1);
}
test("revision-bound MCP proposals do not duplicate or overwrite canon",async()=>{const s=new Store(":memory:");try{await check(s)}finally{s.close()}});
test("native graph draft update is transactional",{skip:!process.env.SURREAL_TEST_URL},async()=>{const s=await SurrealStore.open({url:process.env.SURREAL_TEST_URL!,username:"root",password:process.env.SURREAL_TEST_PASS!});try{await check(s)}finally{await s.close()}});
