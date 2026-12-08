import test from "node:test";
import assert from "node:assert/strict";
import {skillKeys} from "@loreforge/contracts";
import {cleanSheetList,skillLabels} from "../src/characterFields";
test("normalize item drafts only at submission, preserve spaces and punctuation inside items",()=>{
 const draft=["  Silver rope  ","","Potion; rare","  ","Spell of light"];
 assert.deepEqual(cleanSheetList(draft),["Silver rope","Potion; rare","Spell of light"]);assert.equal(draft[0],"  Silver rope  ");assert.equal(draft.length,5);
});
test("all stable skill keys have unique Russian display labels",()=>{
 assert.deepEqual(Object.keys(skillLabels).sort(),[...skillKeys].sort());assert.equal(new Set(Object.values(skillLabels)).size,skillKeys.length);assert.ok(Object.values(skillLabels).every(s=>/[А-Яа-яЁё]/.test(s)));
});
