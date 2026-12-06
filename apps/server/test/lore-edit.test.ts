import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {Store} from "../src/store.js";
import {SurrealStore} from "../src/surreal.js";
import type {Storage} from "../src/domain.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
async function check(s:Storage){
 const cmd=(data:object,who:typeof gm|typeof p=gm)=>Promise.resolve(s.command(who,{id:randomUUID(),...data}));
 const entity={name:"Chronicle",kind:"journal",description:"Public first",visibility:"public",date:"1492-08-03"};
 const a=(await cmd({type:"world.create",entity})).resourceId!;
 const b=(await cmd({type:"world.create",entity:{...entity,name:"Event",kind:"event"}})).resourceId!;
 const edge=(await cmd({type:"world.link",relation:{from:a,to:b,label:"records",visibility:"public"}})).resourceId!;
 assert.equal((await s.neighbors(p,a)).relations.length,1);
 const update={type:"world.update",entityId:b,revision:0,entity:{...entity,name:"Secret event",kind:"event",visibility:"gm"}};
 await assert.rejects(async()=>cmd(update,p),/GM only/);
 await cmd(update);
 assert.equal((await s.neighbors(p,a)).relations.length,0);
 assert.equal((await s.neighbors(gm,a)).relations.length,1);
 await assert.rejects(async()=>cmd(update),/Stale lore revision/);
 await cmd({type:"world.unlink",relationId:edge});
 assert.equal((await s.neighbors(gm,a)).relations.length,0);
}
test("editable lore revision and relation deletion",async()=>{const s=new Store(":memory:");try{await check(s)}finally{s.close()}});
test("native graph update and unlink",{skip:!process.env.SURREAL_TEST_URL},async()=>{const s=await SurrealStore.open({url:process.env.SURREAL_TEST_URL!,username:"root",password:process.env.SURREAL_TEST_PASS!});try{await check(s)}finally{await s.close()}});
