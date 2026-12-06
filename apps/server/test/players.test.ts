import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {makeApp} from "../src/app.js";
import {parsePlayers,validateSecrets} from "../src/auth.js";
const secrets={gm:"g".repeat(32),player:"p".repeat(32),display:"d".repeat(32),mcp:"m".repeat(32),players:{alice:"a".repeat(32),bob:"b".repeat(32)}};
test("individual player credentials isolate movement, character sheets and private rolls",async()=>{
 const {app}=await makeApp({dbPath:":memory:",origin:"http://localhost",secrets});
 try{
 const hdr=(token:string)=>({authorization:"Bearer "+token});
 const session=async(token:string)=>(await app.inject({url:"/api/v1/session",headers:hdr(token)})).json();
 const cmd=async(token:string,data:object)=>app.inject({method:"POST",url:"/api/v1/commands",headers:hdr(token),payload:{id:randomUUID(),...data}});
 const g=await session(secrets.gm),sceneId=g.snapshot.scene.id;
 assert.deepEqual(g.playerIds,["player","player:alice","player:bob"]);
 const a=await session(secrets.players.alice);assert.equal(a.principal.id,"player:alice");assert.equal(a.playerIds,undefined);
 const sheet={name:"Alice",ruleset:"dnd5e-2024",owner:"player:alice",level:1,className:"",abilities:{str:10,dex:10,con:10,int:10,wis:10,cha:10},skills:{},savingThrows:[],hp:10,maxHp:10,armorClass:10,speed:30,inventory:[],spells:[],notes:"private"};
 const actor=(await cmd(secrets.gm,{type:"character.create",sheet})).json().resourceId;
 const token=(await cmd(secrets.gm,{type:"token.create",sceneId,token:{name:"Alice",owner:"player:alice",actorId:actor,hidden:false,x:1,y:1}})).json().resourceId;
 assert.equal((await session(secrets.players.alice)).snapshot.characters.length,1);
 assert.equal((await session(secrets.players.bob)).snapshot.characters.length,0);
 const move={type:"token.move",sceneId,tokenId:token,revision:0,x:2,y:2};
 assert.equal((await cmd(secrets.players.bob,move)).statusCode,403);
 assert.equal((await cmd(secrets.players.alice,move)).statusCode,200);
 assert.equal((await cmd(secrets.players.alice,{type:"dice.roll",sides:20,count:1,modifier:0,private:true})).statusCode,200);
 assert.equal((await session(secrets.players.bob)).snapshot.rolls.length,0);
 assert.equal((await session(secrets.players.alice)).snapshot.rolls.length,1);
 const update={type:"token.update",sceneId,tokenId:token,revision:1,name:"Alice",owner:"player:alice",actorId:actor,hidden:true};
 assert.equal((await cmd(secrets.players.alice,update)).statusCode,403);
 assert.equal((await cmd(secrets.gm,update)).statusCode,200);
 assert.equal((await session(secrets.players.bob)).snapshot.tokens.length,0);
 }finally{await app.close()}
});
test("reject malformed or duplicate credentials",()=>{
 assert.throws(()=>parsePlayers("bad"));
 assert.throws(()=>parsePlayers('{"Bad":"x"}'));
 assert.throws(()=>validateSecrets({...secrets,players:{alice:secrets.gm}}));
});
