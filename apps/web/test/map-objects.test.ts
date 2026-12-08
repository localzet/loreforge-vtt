import test from "node:test";
import assert from "node:assert/strict";
import {orderedObjects,placeStamp,preset,prefabs} from "../src/mapObjectsModel.js";
test("stamps translate without mutation and reject partial placement",()=>{
 const objects=prefabs[0]!.objects;
 assert.equal(placeStamp(objects,4,4,5,5),null);
 assert.equal(placeStamp(objects,1,1,8,8)?.[0]?.x,2);
 assert.equal(objects[0]!.x,1);
});
test("layer and order sorting is stable and legacy objects default to props",()=>{
 const o=preset("crate");
 const items=[{...o,id:"roof",layer:"overlay" as const},{...o,id:"front",order:3},{...o,id:"base",layer:"ground" as const},{...o,id:"default",layer:undefined,order:undefined}];
 assert.deepEqual(orderedObjects(items).map(x=>x.id),["base","default","front","roof"]);
 assert.equal(items[0]!.id,"roof");
});
