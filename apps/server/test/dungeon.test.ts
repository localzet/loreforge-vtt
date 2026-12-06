import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {generateDungeon} from "../src/dungeon.js";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
test("seeded dungeon is reproducible and all floor cells are connected",()=>{
 for(const seed of [0,1,12345,4294967295]){
 const a=generateDungeon(30,24,seed,10);assert.deepEqual(a,generateDungeon(30,24,seed,10));
 const floor=new Set(a.tiles.filter(t=>t.terrain==="stone").map(t=>t.x+","+t.y));assert.ok(floor.size>0);
 const start=[...floor][0]!,visited=new Set([start]),queue=[start];
 for(let i=0;i<queue.length;i++){const [x,y]=queue[i]!.split(",").map(Number);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]] as const){const k=(x!+dx)+","+(y!+dy);if(floor.has(k)&&!visited.has(k)){visited.add(k);queue.push(k)}}}
 assert.equal(visited.size,floor.size);
 }
});
test("bulk brush, undo/redo, scale, protected generation",()=>{
 const s=new Store(":memory:");try{
 const run=(data:object,who:typeof gm|typeof p=gm)=>s.command(who,{id:randomUUID(),...data});
 const sceneId=s.snapshot(gm).scene.id,rect={type:"map.paintRect",sceneId,from:{x:1,y:1},to:{x:3,y:3},terrain:"stone"};
 assert.throws(()=>run(rect,p),/GM only/);
 run(rect);assert.equal(s.snapshot(gm).tiles.length,9);
 run({type:"map.undo",sceneId});assert.equal(s.snapshot(gm).tiles.length,0);
 run({type:"map.redo",sceneId});assert.equal(s.snapshot(gm).tiles.length,9);
 run({type:"map.scale",sceneId,cellFeet:10});assert.equal(s.snapshot(gm).scene.cellFeet,10);
 run({type:"map.undo",sceneId});run({type:"map.paintRect",sceneId,from:{x:4,y:4},to:{x:4,y:4},terrain:"grass"});
 assert.throws(()=>run({type:"map.redo",sceneId}),/No redo/);
 run({type:"scene.generate",name:"Dungeon",width:20,height:20,rooms:6,seed:123});assert.equal(s.snapshot(gm).tiles.length,400);assert.equal(s.snapshot(p).tiles.length,0);assert.equal(s.snapshot(gm).scene.fog,true);
 }finally{s.close()}
});
