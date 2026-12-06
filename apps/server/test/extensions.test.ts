import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {Store} from "../src/store.js";
import {exportCampaign,importCampaign} from "../src/campaign-archive.js";
import type {ExtensionPack} from "@loreforge/contracts";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
const pack:ExtensionPack={format:"loreforge-extension",apiVersion:1,manifest:{key:"example.healing",version:"1.0.0",name:"Healing",author:"Example",license:"CC0-1.0",description:"A data-only rule."},rules:[{name:"Heal",description:"",edition:"dnd5e-2024",concentration:false,effects:[{kind:"heal",formula:"1d8+2",when:"always"}]}],templates:[]};
test("extension packages install atomically, isolate metadata and preserve existing content",async()=>{
 const s=new Store(":memory:"),dest=new Store(":memory:");try{
 const run=(data:object,who:typeof gm|typeof p=gm)=>s.command(who,{id:randomUUID(),...data});
 assert.throws(()=>run({type:"extension.install",pack},p),/GM only/);
 const invalid={...pack,rules:[...pack.rules,{...pack.rules[0],effects:[{kind:"heal",formula:"eval()",when:"always"}]}]};
 assert.throws(()=>run({type:"extension.install",pack:invalid}),/Invalid formula/);
 assert.equal(s.snapshot(gm).rules.length,0);
 const command={type:"extension.install",id:randomUUID(),pack};assert.deepEqual(s.command(gm,command),s.command(gm,command));
 assert.equal(s.snapshot(gm).extensions?.length,1);assert.equal(s.snapshot(gm).rules.length,1);assert.equal(s.snapshot(p).extensions?.length,0);
 assert.throws(()=>run({type:"extension.install",pack}),/already installed/);
 const archive=await exportCampaign(s,null,gm,"Example");await importCampaign(dest,null,gm,archive);
 assert.equal(dest.snapshot(gm).extensions?.[0]?.ruleIds[0],dest.snapshot(gm).rules[0]?.id);
 run({type:"extension.detach",key:pack.manifest.key});assert.equal(s.snapshot(gm).extensions?.length,0);assert.equal(s.snapshot(gm).rules.length,1);
 }finally{s.close();dest.close()}
});
