import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store } from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,player={id:"player",role:"player"} as const,display={id:"display",role:"display"} as const;
test("ownership, revision, duplicate command, visibility, durability",()=>{
 const dir=mkdtempSync(join(tmpdir(),"loreforge-"));const path=join(dir,"test.db");
 let s=new Store(path);
 try{
  const create=(hidden:boolean,owner:"gm"|"player")=>s.command(gm,{type:"token.create",id:randomUUID(),token:{name:"Test",x:1,y:1,owner,hidden}}).resourceId!;
  const own=create(false,"player"),secret=create(true,"gm");
  assert.equal(s.snapshot(player).tokens.length,1);
  assert.throws(()=>s.command(player,{type:"token.move",id:randomUUID(),tokenId:secret,revision:0,x:2,y:2}),/unavailable/);
  const c={type:"token.move",id:randomUUID(),tokenId:own,revision:0,x:2,y:2};
  assert.deepEqual(s.command(player,c),s.command(player,c));
  assert.throws(()=>s.command(player,{...c,x:3}),/reused/);
  assert.throws(()=>s.command(player,{...c,id:randomUUID()}),/Stale/);
  assert.throws(()=>s.command(display,{...c,id:randomUUID()}),/read only/);
  const roll={type:"dice.roll",id:randomUUID(),sides:20,count:2,modifier:3,private:true};
  assert.deepEqual(s.command(gm,roll),s.command(gm,roll));
  assert.equal(s.snapshot(player).rolls.length,0);
  assert.equal(s.snapshot(gm).rolls.length,1);
  s.close();s=new Store(path);assert.equal(s.snapshot(player).tokens[0]?.x,2);assert.equal(s.snapshot(gm).rolls.length,1);
 }finally{s.close();rmSync(dir,{recursive:true,force:true})}
});
test("drafts require GM, graph endpoints cannot leak",()=>{
 const s=new Store(":memory:");
 try{
  const draft=s.createDraft({kind:"deity",name:"Secret god",description:"Hidden",visibility:"gm"});
  assert.equal(s.snapshot(player).drafts.length,0);
  const c={type:"draft.approve",id:randomUUID(),draftId:draft.id};
  assert.throws(()=>s.command(player,c),/GM only/);
  const a=s.command(gm,c).resourceId!;
  const b=s.command(gm,{type:"world.create",id:randomUUID(),entity:{kind:"npc",name:"Public",description:"",visibility:"public"}}).resourceId!;
  s.command(gm,{type:"world.link",id:randomUUID(),relation:{from:a,to:b,label:"knows",visibility:"public"}});
  assert.equal(s.snapshot(player).entities.length,1);assert.equal(s.snapshot(player).relations.length,0);
 }finally{s.close()}
});
