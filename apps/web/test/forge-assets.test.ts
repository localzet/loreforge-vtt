import test from "node:test";
import assert from "node:assert/strict";
import {builtinModelKeys} from "@loreforge/contracts";
import {forgeModels,modelObject} from "../src/forgeAssets.js";
import {demoWorld} from "../src/forgeDemo.js";
test("Forge catalog covers every bundled model and keeps ground pieces below props",()=>{
 assert.deepEqual(forgeModels.map(m=>m.key).sort(),[...builtinModelKeys].sort());
 assert.equal(forgeModels.length,23);
 assert.equal(modelObject("floor").layer,"ground");
 assert.equal(modelObject("floor-detail").layer,"ground");
 assert.equal(modelObject("banner").layer,"prop");
});

test("three-level demo world validates with the expanded model catalog",()=>{
 const maps=demoWorld("Forge asset validation");
 assert.equal(maps.length,3);
 assert.ok(maps.every(map=>map.objects.length>0&&map.objects.every(object=>!object.modelKey||builtinModelKeys.includes(object.modelKey))));
});
