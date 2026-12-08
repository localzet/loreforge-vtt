import test from "node:test";
import assert from "node:assert/strict";
import type {CustomField} from "@loreforge/contracts";
import {sheetSections,moveSheetField} from "../src/sheetLayout";
const fields:CustomField[]=[{key:"gold",label:"Gold",kind:"number",section:"Inventory",span:"half"},{key:"notes",label:"Notes",kind:"text"},{key:"silver",label:"Silver",kind:"number",section:"Inventory",span:"half"},{key:"total",label:"Total",kind:"calculated",base:0,terms:[{field:"gold",multiplier:1}],section:"Totals"}];
test("groups by first section occurrence, legacy fields stay in default group",()=>{
 assert.deepEqual(sheetSections(fields).map(s=>[s.name,s.fields.map(f=>f.key)]),[["Inventory",["gold","silver"]],["",["notes"]],["Totals",["total"]]]);
 assert.equal(sheetSections(fields)[0]!.fields[0]!.span,"half");
});
test("reorder changes section ordering without changing keys or formula references",()=>{
 const moved=moveSheetField(fields,3,0);
 assert.deepEqual(moved.map(f=>f.key),["total","gold","notes","silver"]);
 assert.equal(sheetSections(moved)[0]!.name,"Totals");
 assert.deepEqual(moved[0],fields[3]);assert.equal(fields[0]!.key,"gold");
 assert.equal(moveSheetField(fields,0,-1),fields);assert.equal(moveSheetField(fields,1,1),fields);
});
