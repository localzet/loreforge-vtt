import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {Store} from "../src/store.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
test("darkness, walls, darkvision and area clipping are server-authoritative",()=>{
 const s=new Store(":memory:");
 const run=(type:string,payload:object={},who:typeof gm|typeof p=gm)=>s.command(who,{type,id:randomUUID(),...payload});
 try{
 const sceneId=run("scene.create",{name:"Dark room",width:10,height:10}).resourceId!;
 const tokenId=run("token.create",{sceneId,token:{name:"Hero",owner:"player",hidden:false,x:1,y:2}}).resourceId!;
 run("fog.configure",{sceneId,enabled:true,visionRadius:8});
 run("map.lighting",{sceneId,lighting:"dark"});run("fog.reset",{sceneId});
 assert.equal(s.snapshot(p).visible.length,1);
 run("light.create",{sceneId,light:{x:1,y:2,radius:5}});
 const door=run("wall.create",{sceneId,wall:{ax:3,ay:0,bx:3,by:10,door:true,open:false}}).resourceId!;
 run("fog.reset",{sceneId});
 assert.ok(s.snapshot(p).visible.some(c=>c.x===2&&c.y===2));
 assert.ok(!s.snapshot(p).visible.some(c=>c.x===4&&c.y===2));
 assert.ok(!s.snapshot(gm).illuminated!.some(c=>c.x===4&&c.y===2));
 const area={name:"Fire",from:{x:1,y:2},to:{x:5,y:2},kind:"circle",color:"red",hidden:false};
 run("area.create",{sceneId,area});
 run("area.create",{sceneId,area:{...area,name:"GM secret",hidden:true}});
 const v=s.snapshot(p);
 assert.equal(v.scene.areas,undefined);assert.equal(v.areaCells?.length,1);assert.ok(v.areaCells![0]!.cells.every(c=>c.x<3));assert.ok(!JSON.stringify(v).includes("GM secret"));
 assert.throws(()=>run("area.create",{sceneId,area},p),/GM only/);
 run("wall.toggle",{sceneId,wallId:door});
 assert.ok(s.snapshot(p).visible.some(c=>c.x===4&&c.y===2));
 const light=s.snapshot(gm).lights[0]!;
 run("light.delete",{sceneId,lightId:light.id});run("fog.reset",{sceneId});
 assert.equal(s.snapshot(p).visible.length,1);
 run("token.update",{sceneId,tokenId,revision:0,name:"Hero",owner:"player",hidden:false,actorId:null,darkvision:4});
 assert.ok(s.snapshot(p).visible.some(c=>c.x===4&&c.y===2));
 run("scene.create",{name:"Other",width:10,height:10});
 assert.equal(s.snapshot(gm).areaCells?.length,0);
 run("scene.activate",{sceneId});assert.equal(s.snapshot(gm).scene.areas?.length,2);
 }finally{s.close()}
});
