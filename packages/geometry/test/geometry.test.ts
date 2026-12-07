import test from "node:test";
import assert from "node:assert/strict";
import {findPath,movementCost,visibleCells,knownWall,key} from "../src/index.js";
import type {SceneMeta,Wall} from "@loreforge/contracts";
const scene:SceneMeta={id:"test",name:"Test",width:6,height:6,fog:true,visionRadius:6};
const wall:Wall={id:"wall",ax:3,ay:0,bx:3,by:6,door:true,open:false};
test("closed wall blocks path and vision, open door permits both",()=>{
 const a={x:1,y:2},b={x:4,y:2};
 assert.equal(findPath(scene,a,b,[],[wall]),null);
 assert.ok(!visibleCells(scene,[a],[],[wall]).some(p=>key(p)===key(b)));
 assert.ok(findPath(scene,a,b,[],[{...wall,open:true}]));
 assert.ok(visibleCells(scene,[a],[],[{...wall,open:true}]).some(p=>key(p)===key(b)));
 assert.equal(knownWall(wall,new Set(["2,2"])),false);
});

test("weighted movement chooses a cheaper detour and respects explored cells and walls",()=>{
 const a={x:0,y:1},b={x:4,y:1};
 const difficult=Array.from({length:4},(_,i)=>({x:i+1,y:1,terrain:"difficult" as const}));
 assert.equal(movementCost(scene,a,b,[],[]),4);
 assert.equal(movementCost(scene,a,b,difficult,[]),7);
 const corridor=new Set(Array.from({length:5},(_,i)=>i+",1"));
 assert.equal(movementCost(scene,a,b,difficult,[],corridor),8);
 assert.equal(movementCost(scene,b,b,difficult,[]),0);
 assert.equal(movementCost(scene,{x:1,y:1},{x:0,y:1},difficult,[]),1);
 assert.equal(movementCost(scene,a,b,difficult,[wall]),null);
 assert.equal(movementCost(scene,a,b,difficult,[{...wall,open:true}]),7);
 assert.equal(movementCost(scene,a,b,difficult,[],new Set(["0,1"])),null);
});
