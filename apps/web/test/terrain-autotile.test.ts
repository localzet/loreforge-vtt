import test from "node:test";
import assert from "node:assert/strict";
import type {Tile} from "@loreforge/contracts";
import {terrainMasks,atlasCell} from "../src/terrainAutotile";
test("all sixteen mask variants map to a row-major 4x4 atlas",()=>{
 for(let mask=0;mask<16;mask++){
  const center:Tile={x:3,y:3,terrain:"grass"},adj:Tile[]=[{x:3,y:2,terrain:"grass"},{x:4,y:3,terrain:"grass"},{x:3,y:4,terrain:"grass"},{x:2,y:3,terrain:"grass"}];
  const tiles=[center,...adj.filter((_,i)=>mask&(1<<i))];
  assert.equal(terrainMasks(tiles)[0]!.mask,mask);assert.deepEqual(atlasCell(mask),{x:mask%4,y:Math.floor(mask/4)});
 }
 assert.throws(()=>atlasCell(16));
});
test("different and undisclosed materials do not affect the mask",()=>{
 const tiles:Tile[]=[{x:0,y:0,terrain:"grass"},{x:1,y:0,terrain:"water"},{x:0,y:1,terrain:"grass"}];
 assert.equal(terrainMasks(tiles)[0]!.mask,4);
 assert.equal(terrainMasks(tiles.slice(0,1))[0]!.mask,0);
});
