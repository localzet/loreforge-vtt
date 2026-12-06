import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {parseDiceFormula,evaluateDiceFormula} from "@loreforge/contracts";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const,q={id:"player:other",role:"player"} as const;
test("bounded mixed dice syntax, signed terms and deterministic evaluation",()=>{
 const parsed=parseDiceFormula("2D6 + d8 - 1d4 + 3 - 1");
 assert.equal(parsed.normalized,"2d6+1d8-1d4+2");assert.equal(evaluateDiceFormula(parsed,s=>s).total,18);
 for(const invalid of ["","2","2d7","0d6","21d6","20d6+20d6+1d4","1d6 2d8","d6++d8","d6+","1d6*3","(d6)","d6+999999","d6+alert(1)","1d20.5"])assert.throws(()=>parseDiceFormula(invalid),RangeError,invalid);
});
test("private macros are owned, stored, and rolled idempotently",()=>{
 const s=new Store(":memory:");try{
 const macroId=s.command(p,{type:"dice.macro.save",id:randomUUID(),name:"Attack",formula:"d20+d4+3",private:true}).resourceId!;
 assert.equal(s.snapshot(q).macros.length,0);
 assert.throws(()=>s.command(q,{type:"dice.macro.roll",id:randomUUID(),macroId}),/unavailable/);
 const cmd={type:"dice.macro.roll",id:randomUUID(),macroId};
 assert.deepEqual(s.command(p,cmd),s.command(p,cmd));const roll=s.snapshot(p).rolls[0]!;
 assert.equal(roll.total,roll.groups!.reduce((sum,g)=>sum+g.sign*g.values.reduce((a,b)=>a+b,0),roll.modifier));
 assert.equal(s.snapshot(q).rolls.length,0);assert.equal(s.snapshot(gm).rolls.length,1);
 }finally{s.close()}
});
