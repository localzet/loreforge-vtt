import test from "node:test";
import assert from "node:assert/strict";
import {findPath,visibleCells,knownWall,key} from "../src/index.js";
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
