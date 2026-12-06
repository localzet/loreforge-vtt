import test from "node:test";
import assert from "node:assert/strict";
import {diceFaces,displayDice} from "../src/diceGeometry";
for(const sides of [4,6,8,10,12,20])test("convex die D"+sides,()=>{
 const f=diceFaces(sides);assert.equal(f.length,sides);
 assert.deepEqual(f.map(x=>x.value).sort((a,b)=>a-b),Array.from({length:sides},(_,i)=>i+1));
 assert.ok(f.every(x=>x.vertices.length===(sides===6||sides===10?4:sides===12?5:3)));
 assert.ok(f.every(x=>Math.abs(Math.hypot(...x.normal)-1)<1e-6));
});
test("percentile dice use 00 and 0 for 100",()=>{
 assert.deepEqual(displayDice(100,[100,37,1]).map(d=>d.label(d.value)),["00","0","30","7","00","1"]);
});
