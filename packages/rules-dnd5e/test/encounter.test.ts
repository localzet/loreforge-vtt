import test from "node:test";
import assert from "node:assert/strict";
import {encounterBudget} from "../src/index.js";
test("edition-specific encounter budget and mixed-level party",()=>{
 const a=encounterBudget("dnd5e-2014",[1,2,3,4],[{xp:100,count:4}]);assert.deepEqual(a.budget,[275,550,825,1200]);assert.equal(a.rawXp,400);assert.equal(a.adjustedXp,800);assert.equal(a.difficulty,"medium");
 const b=encounterBudget("dnd5e-2024",[5,5,5,5],[{xp:450,count:5}]);assert.deepEqual(b.budget,[2000,3000,4400]);assert.equal(b.adjustedXp,2250);assert.equal(b.difficulty,"moderate");
});
