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

test("diagonal costs and blocked or unknown corners",()=>{
 const a={x:1,y:1},b={x:3,y:3},equal={...scene,movementMode:"diagonal" as const},weighted={...scene,movementMode:"diagonal-1.5" as const};
 assert.equal(movementCost(scene,a,b,[],[]),4);
 assert.equal(movementCost(equal,a,b,[],[]),2);
 assert.equal(movementCost(weighted,a,b,[],[]),3);
 assert.equal(findPath(equal,a,b,[],[])!.length,3);
 const dest={x:2,y:2};
 assert.equal(movementCost(weighted,a,dest,[{...dest,terrain:"difficult"}],[]),3);
 const blocked=[{x:2,y:1,terrain:"wall" as const},{x:1,y:2,terrain:"wall" as const}];
 const local=new Set(["1,1","2,1","1,2","2,2"]);
 assert.equal(movementCost(equal,a,dest,blocked,[],local),null);
 assert.equal(findPath(equal,a,dest,blocked,[],local),null);
 assert.equal(movementCost(equal,a,dest,[],[],new Set(["1,1","2,2"])),null);
 const door={id:"door",ax:2,ay:1,bx:2,by:2,door:true,open:false};
 assert.equal(movementCost(equal,a,dest,[],[door],local),2);
 assert.equal(movementCost(equal,a,dest,[],[{...door,open:true}],local),1);
});
