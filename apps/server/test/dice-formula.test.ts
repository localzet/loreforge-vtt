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

test("keep/drop selection preserves every rolled die and deterministic ties",()=>{
 const values=[4,6,6,1];
 for(const [suffix,indices,total] of [["kh2",[1,2],12],["kl2",[0,3],5],["dh1",[0,2,3],11],["dl1",[0,1,2],16]] as const){
  let i=0;const result=evaluateDiceFormula(parseDiceFormula("4D6"+suffix),()=>values[i++]!);
  assert.deepEqual(result.groups[0]!.values,values);
  assert.deepEqual(result.groups[0]!.keptIndices,indices);
  assert.equal(result.total,total);
  assert.equal(i,4);
 }
 let i=0;const mixed=evaluateDiceFormula(parseDiceFormula("d20 - 4d6kh2 + 3"),()=>[20,...values][i++]!);
 assert.equal(mixed.total,11);assert.equal(mixed.formula,"1d20-4d6kh2+3");
 assert.equal(mixed.groups[0]!.keptIndices,undefined);
 for(const invalid of ["4d6kh0","4d6kh5","4d6dh4","4d6dl0","4d6kh","4d6kh2kl1","d20kh2","4d6kh-1","4d6kh9999999999999999","20d6kh1+20d6kl1+d4"])assert.throws(()=>parseDiceFormula(invalid),RangeError,invalid);
});
test("selected dice survive macro persistence, private projection and retries",()=>{
 const s=new Store(":memory:");try{
  const macroId=s.command(p,{type:"dice.macro.save",id:randomUUID(),name:"Keep best",formula:"4d6kh3+2",private:true}).resourceId!;
  const cmd={type:"dice.macro.roll",id:randomUUID(),macroId};
  assert.deepEqual(s.command(p,cmd),s.command(p,cmd));
  const roll=s.snapshot(p).rolls[0]!,g=roll.groups![0]!;
  assert.equal(g.values.length,4);assert.equal(g.keptIndices!.length,3);
  assert.equal(roll.total,g.keptIndices!.reduce((sum,i)=>sum+g.values[i]!,2));
  assert.equal(s.snapshot(p).rolls.length,1);assert.equal(s.snapshot(q).rolls.length,0);
  assert.deepEqual(s.snapshot(gm).rolls[0],roll);
 }finally{s.close()}
});

test("reroll once preserves replaced dice and explosion chains have explicit limits",()=>{
 let i=0;const r=evaluateDiceFormula(parseDiceFormula("3D6r1+2"),()=>[1,1,6,1,4][i++]!);
 assert.equal(r.formula,"3d6r1+2");assert.equal(r.total,13);
 assert.deepEqual(r.groups[0]!.values,[1,1,6,1,4]);assert.deepEqual(r.groups[0]!.keptIndices,[1,2,4]);assert.equal(i,5);
 i=0;const e=evaluateDiceFormula(parseDiceFormula("2d6!2-d4"),()=>[6,6,6,6,2,3][i++]!);
 assert.equal(e.total,23);assert.deepEqual(e.groups[0]!.values,[6,6,6,6,2]);assert.equal(i,6);
 let draws=0;assert.equal(evaluateDiceFormula(parseDiceFormula("20d100!3"),s=>{draws++;return s}).total,8000);assert.equal(draws,80);
 for(const invalid of ["d6r0","d6r7","d6r","d6!","d6!0","d6!4","d6!2kh1","d6r1!2","20d6!3+d4","20d6r1+20d6!2"])assert.throws(()=>parseDiceFormula(invalid),RangeError,invalid);
});
test("extended formula macro retries retain authoritative original results",()=>{
 const s=new Store(":memory:");try{
  const macroId=s.command(p,{type:"dice.macro.save",id:randomUUID(),name:"Reroll and explode",formula:"2d6r6+2d6!2",private:true}).resourceId!;
  const cmd={type:"dice.macro.roll",id:randomUUID(),macroId};
  assert.deepEqual(s.command(p,cmd),s.command(p,cmd));
  const roll=s.snapshot(p).rolls[0]!;
  assert.equal(roll.formula,"2d6r6+2d6!2");
  assert.equal(roll.total,roll.groups!.reduce((sum,g)=>sum+g.values.reduce((n,v,i)=>n+(g.keptIndices===undefined||g.keptIndices.includes(i)?v:0),0),0));
  assert.equal(s.snapshot(p).rolls.length,1);assert.equal(s.snapshot(q).rolls.length,0);
 }finally{s.close()}
});
