import test from "node:test";
import assert from "node:assert/strict";
import {classProgression} from "../src/index.js";
import type {ClassKey,ClassLevel} from "@loreforge/contracts";
const ability={str:13,dex:13,con:10,int:13,wis:13,cha:13};
const cl=(key:ClassKey,level:number,thirdCaster=false):ClassLevel=>({key,level,subclass:"",thirdCaster});
test("edition-specific multiclass spell slots, pact magic and hit dice",()=>{
 assert.equal(classProgression("dnd5e-2014",[cl("paladin",1)],ability).slots.length,0);
 assert.deepEqual(classProgression("dnd5e-2024",[cl("paladin",1)],ability).slots,[{level:1,max:2}]);
 assert.equal(classProgression("dnd5e-2014",[cl("wizard",3),cl("paladin",3)],ability).casterLevel,4);
 assert.equal(classProgression("dnd5e-2024",[cl("wizard",3),cl("paladin",3)],ability).casterLevel,5);
 const warlock=classProgression("dnd5e-2024",[cl("warlock",11),cl("wizard",5)],ability);
 assert.deepEqual(warlock.pact,{level:5,max:3});assert.equal(warlock.casterLevel,5);assert.equal(warlock.proficiency,5);
 assert.equal(warlock.hitDice.length,2);
 assert.equal(classProgression("dnd5e-2024",[cl("fighter",3,true)],ability).casterLevel,1);
 assert.equal(classProgression("dnd5e-2024",[cl("fighter",4,true),cl("wizard",3)],ability).casterLevel,4);
 assert.ok(classProgression("dnd5e-2024",[cl("fighter",3),cl("wizard",2)],{...ability,int:8}).warnings.length>0);
 assert.throws(()=>classProgression("dnd5e-2024",[cl("wizard",20),cl("fighter",1)],ability));
});
