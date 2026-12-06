import test from "node:test";
import assert from "node:assert/strict";
import {Compendium} from "../src/compendium.js";
test("localized starter, edition isolation and license provenance",()=>{
 const c=new Compendium();const result=c.search({query:"огненный шар",edition:"dnd5e-2024"});
 assert.equal(result.length,1);assert.equal(result[0]!.kind,"spell");assert.equal(result[0]!.source.license,"CC-BY-4.0");assert.equal(c.get(result[0]!.id)?.data.damage,"8d6");
 assert.equal(c.search({query:"fireball",kind:"item"}).length,0);
});
