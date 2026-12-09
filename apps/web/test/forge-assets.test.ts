import test from "node:test";
import assert from "node:assert/strict";
import {builtinModelKeys} from "@loreforge/contracts";
import {forgeModels,modelObject} from "../src/forgeAssets.js";
test("Forge catalog covers every bundled model and keeps ground pieces below props",()=>{
 assert.deepEqual(forgeModels.map(m=>m.key).sort(),[...builtinModelKeys].sort());
 assert.equal(forgeModels.length,23);
 assert.equal(modelObject("floor").layer,"ground");
 assert.equal(modelObject("floor-detail").layer,"ground");
 assert.equal(modelObject("banner").layer,"prop");
});
