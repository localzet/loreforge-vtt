import test from "node:test";
import assert from "node:assert/strict";
import {builtinModelKeys} from "@loreforge/contracts";
import {forgeModels,modelObject,relatedForgeLevels} from "../src/forgeAssets.js";
import type {FloorLink,SceneMeta} from "@loreforge/contracts";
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

test("3D floor stack includes linked scenes outside the Forge naming group",()=>{
 const current:SceneMeta={id:"current",name:"Cavern",width:8,height:8,fog:true,visionRadius:5};
 const target:SceneMeta={id:"target",name:"Watchtower",width:8,height:8,fog:true,visionRadius:5};
 const link:FloorLink={id:"portal",name:"Stairs",from:{sceneId:"current",x:1,y:1},to:{sceneId:"target",x:2,y:2}};
 assert.deepEqual(relatedForgeLevels(current,[current,target],[link]),["current","target"]);
});
test("Forge level groups remain intact while external linked scenes are included",()=>{
 const lower:SceneMeta={id:"lower",name:"Forge: Citadel · 01 — Catacombs",width:8,height:8,fog:true,visionRadius:5};
 const middle:SceneMeta={id:"middle",name:"Forge: Citadel · 02 — Tavern",width:8,height:8,fog:true,visionRadius:5};
 const upper:SceneMeta={id:"upper",name:"Forge: Citadel · 03 — Gallery",width:8,height:8,fog:true,visionRadius:5};
 const external:SceneMeta={id:"external",name:"Watchtower",width:8,height:8,fog:true,visionRadius:5};
 const link:FloorLink={id:"portal",name:"Stairs",from:{sceneId:"lower",x:1,y:1},to:{sceneId:"external",x:2,y:2}};
 assert.deepEqual(relatedForgeLevels(lower,[lower,middle,upper,external],[link]),["lower","external","middle","upper"]);
});
