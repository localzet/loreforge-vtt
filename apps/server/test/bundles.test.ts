import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {Store} from "../src/store.js";
import {SurrealStore} from "../src/surreal.js";
import type {Storage} from "../src/domain.js";
import type {DraftBundleInput} from "@loreforge/contracts";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
async function check(s:Storage){
 const input:DraftBundleInput={title:"Pantheon",nodes:[
  {key:"pantheon",entity:{kind:"pantheon",name:"Dawn",description:"",visibility:"public"}},
  {key:"god",entity:{kind:"deity",name:"Secret god",description:"secret",visibility:"gm"}}
 ],edges:[{from:{type:"new",key:"pantheon"},to:{type:"new",key:"god"},label:"includes",visibility:"public"}]};
 const before=(await s.snapshot(gm)).entities.length;
 await assert.rejects(async()=>s.createBundle({...input,nodes:[input.nodes[0]!,input.nodes[0]!]}),/Duplicate/);
 const b=await s.createBundle(input);
 assert.equal((await s.snapshot(p)).bundles.length,0);assert.equal((await s.snapshot(gm)).entities.length,before);
 const cmd={id:randomUUID(),type:"bundle.approve",bundleId:b.id};
 await assert.rejects(async()=>s.command(p,cmd),/GM only/);
 const receipt=await s.command(gm,cmd);
 assert.deepEqual(await s.command(gm,cmd),receipt);
 const snap=await s.snapshot(gm),pub=await s.snapshot(p);
 assert.equal(snap.entities.length,before+2);
 assert.ok(!snap.bundles.some(x=>x.id===b.id));
 const node=snap.entities.at(-2)!;assert.equal((await s.neighbors(gm,node.id)).entities.length,2);
 assert.equal((await s.neighbors(p,node.id)).entities.length,1);
 assert.ok(!pub.entities.some(e=>e.id===snap.entities.at(-1)!.id));
}
test("bundle preview and atomic approval",async()=>{const s=new Store(":memory:");try{await check(s)}finally{s.close()}});
test("bundle native graph transaction",{skip:!process.env.SURREAL_TEST_URL},async()=>{
 const s=await SurrealStore.open({url:process.env.SURREAL_TEST_URL!,username:"root",password:process.env.SURREAL_TEST_PASS!});
 try{await check(s)}finally{await s.close()}
});
