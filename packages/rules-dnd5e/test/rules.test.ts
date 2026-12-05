import test from "node:test";
import assert from "node:assert/strict";
import {abilityModifier,proficiencyBonus,pointBuyTotal,d20SuccessChance,averageDice} from "../src/index.js";
test("ability and proficiency progression",()=>{assert.equal(abilityModifier(9),-1);assert.equal(abilityModifier(18),4);assert.deepEqual([1,5,9,13,17,20].map(proficiencyBonus),[2,3,4,5,6,6]);assert.throws(()=>proficiencyBonus(21))});
test("point buy and dice math",()=>{assert.equal(pointBuyTotal([15,14,13,12,10,8]),27);assert.throws(()=>pointBuyTotal([16,8,8,8,8,8]));assert.equal(averageDice(8,6),28);assert.equal(d20SuccessChance(5,16),.5);assert.equal(d20SuccessChance(5,16,"advantage"),.75)});
