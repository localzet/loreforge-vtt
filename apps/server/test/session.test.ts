import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,a={id:"player:a",role:"player"} as const,b={id:"player:b",role:"player"} as const,display={id:"display",role:"display"} as const;
test("session chat, private checks, physical dice and advantage",()=>{
 const s=new Store(":memory:");
 const run=(p:typeof gm|typeof a|typeof b|typeof display,payload:object)=>s.command(p,{id:randomUUID(),...payload});
 try{
 run(a,{type:"chat.send",text:"hello",private:false});
 run(a,{type:"chat.send",text:"secret",private:true});
 assert.equal(s.snapshot(gm).chat.length,2);assert.equal(s.snapshot(b).chat.length,1);assert.equal(s.snapshot(a).chat.length,2);assert.equal(s.snapshot(display).chat.length,1);
 assert.throws(()=>run(display,{type:"chat.send",text:"no",private:false}),/read only/);
 for(const mode of ["advantage","disadvantage"]){
 run(a,{type:"dice.roll",sides:20,count:1,modifier:3,private:true,mode,label:"Check"});
 const r=s.snapshot(a).rolls.at(-1)!;assert.equal(r.values.length,2);assert.equal(r.total,(mode==="advantage"?Math.max(...r.values):Math.min(...r.values))+3);
 }
 assert.equal(s.snapshot(b).rolls.length,0);
 assert.throws(()=>run(a,{type:"dice.roll",sides:6,count:1,modifier:0,private:false,mode:"advantage"}),/requires one D20/);
 assert.throws(()=>run(a,{type:"dice.manual",sides:6,values:[7],modifier:0,private:false}),/outside range/);
 run(a,{type:"dice.manual",sides:6,values:[4,6],modifier:2,private:false});
 const r=s.snapshot(b).rolls.at(-1)!;assert.equal(r.total,12);assert.equal(r.manual,true);
 }finally{s.close()}
});
