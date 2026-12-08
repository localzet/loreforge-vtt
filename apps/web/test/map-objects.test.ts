import test from "node:test";
import assert from "node:assert/strict";
import {orderedObjects,placeStamp,preset,prefabs,scatterObjects} from "../src/mapObjectsModel.js";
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

test("scatter is reproducible, bounded, avoids occupied footprints and walls",()=>{
 const template=preset("tree"),occupied=[{...template,x:0,y:0}],walls=[{x:2,y:2}],opts={count:32,radius:5,rotate:true};
 const a=scatterObjects(template,0,0,8,8,occupied,walls,opts,123);
 assert.ok(a.length>0&&a.length<=32);assert.deepEqual(a,scatterObjects(template,0,0,8,8,occupied,walls,opts,123));
 const used=new Set(["0,0","1,0","0,1","1,1","2,2"]);
 for(const o of a){assert.ok(o.x>=0&&o.y>=0&&o.x+o.width<=8&&o.y+o.height<=8);for(let y=o.y;y<o.y+o.height;y++)for(let x=o.x;x<o.x+o.width;x++){const k=x+","+y;assert.ok(!used.has(k));used.add(k)}}
 assert.deepEqual(scatterObjects(template,0,0,2,2,occupied,[],opts,1),[]);
 assert.deepEqual(scatterObjects(template,0,0,8,8,[],[],{...opts,count:33},1),[]);
});
