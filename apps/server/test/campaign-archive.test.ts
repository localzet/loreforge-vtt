import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {Store} from "../src/store.js";
import {SurrealStore} from "../src/surreal.js";
import {AssetStore} from "../src/assets.js";
import {exportCampaign,importCampaign,validateArchive} from "../src/campaign-archive.js";
import type {Storage} from "../src/domain.js";
const gm={id:"gm",role:"gm"} as const,p={id:"player",role:"player"} as const;
async function check(source:Storage,target:Storage,assets:AssetStore,targetAssets:AssetStore){
 const cmd=(data:object)=>Promise.resolve(source.command(gm,{id:randomUUID(),...data}));
 const lower=(await source.snapshot(gm)).scene.id;
 const a=(await cmd({type:"world.create",entity:{kind:"deity",name:"Secret god",description:"Hidden",visibility:"gm"}})).resourceId!;
 const b=(await cmd({type:"world.create",entity:{kind:"npc",name:"Follower",description:"Public",visibility:"public"}})).resourceId!;
 await cmd({type:"world.link",relation:{from:a,to:b,label:"follows",visibility:"public"}});
 const scene=(await cmd({type:"scene.create",name:"Temple",width:5,height:5})).resourceId!;
 await cmd({type:"fog.visionMode",sceneId:scene,mode:"individual"});
 await cmd({type:"map.movementMode",sceneId:scene,mode:"diagonal-1.5"});
 await cmd({type:"tile.paint",sceneId:scene,x:0,y:0,terrain:"wall"});
 await cmd({type:"floorLink.create",sceneId:scene,link:{name:"Stairs",from:{sceneId:scene,x:1,y:1},to:{sceneId:lower,x:2,y:2}}});
 const jpeg=Buffer.from([255,216,255,224,255,217]),asset=assets.put(jpeg,"image/jpeg");
 assets.putTiles(asset,5,5,Array.from({length:25},(_,i)=>({x:i%5,y:Math.floor(i/5),jpeg:jpeg.toString("base64")})));
 await cmd({type:"map.background",sceneId:scene,backgroundId:asset});
 await cmd({type:"map.background.tiles",sceneId:scene,backgroundId:asset});
 const propPng=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf5sAAAAASUVORK5CYII=","base64"),prop=assets.putProp(propPng,"image/png");
 await cmd({type:"mapAsset.register",assets:[{assetId:prop,name:"Altar",author:"Test author",license:"CC0-1.0",category:"Furniture",tags:[],width:1,height:1,mime:"image/png",bytes:propPng.length}]});
 await cmd({type:"object.create",sceneId:scene,object:{name:"Altar",kind:"table",x:2,y:2,width:1,height:1,hidden:true,assetId:prop,layer:"overlay",rotation:90}});
 await assert.rejects(()=>exportCampaign(source,assets,p,"Denied"),/GM only/);
 const material={color:"#aabbcc",roughness:.3,metallic:.6,emissive:"#ff5500",emission:.5};
 const atmosphere={weather:"embers",fogDensity:.02,fogColor:"#334455",ambient:.4,exposure:1.2,sunColor:"#ffcc99",sunIntensity:.6,glow:.7,particleRate:120,wind:.5};
 const appearance={color:"#66ccff",intensity:2,flicker:.15,height:1.4};
 const object=(await source.snapshot(gm)).objects[0]!;
 await cmd({type:"object.material",sceneId:scene,objectId:object.id,material});await cmd({type:"map.material",sceneId:scene,terrain:"stone",material});await cmd({type:"map.atmosphere",sceneId:scene,atmosphere});
 const light=(await cmd({type:"light.create",sceneId:scene,light:{x:1,y:1,radius:3}})).resourceId!;await cmd({type:"light.appearance",sceneId:scene,lightId:light,appearance});
 const archive=await exportCampaign(source,assets,gm,"Campaign");assert.equal(archive.scenes.length,2);assert.equal(archive.floorLinks.length,1);
 const exported=archive.scenes.find(s=>s.id===scene)!;
 assert.equal(exported.map.visionMode,"individual");assert.equal(exported.map.movementMode,"diagonal-1.5");
 assert.throws(()=>validateArchive({...archive,images:[{...archive.images[0]!,sha256:"0".repeat(64)}]}),/checksum/);
 const invalid=JSON.parse(JSON.stringify(archive)) as typeof archive;invalid.scenes.find(s=>s.id===lower)!.map.tiles.push({x:2,y:2,terrain:"wall"});assert.throws(()=>validateArchive(invalid),/Invalid portal endpoint/);
 await assert.rejects(()=>importCampaign(target,targetAssets,p,archive),/GM only/);
 await importCampaign(target,targetAssets,gm,archive);
 const g=await target.snapshot(gm),v=await target.snapshot(p);
 assert.equal(g.entities.length,2);assert.equal(v.entities.length,1);assert.equal(v.relations.length,0);assert.equal((await target.neighbors(gm,a)).relations.length,1);
 assert.equal(g.scenes.length,2);assert.equal(g.floorLinks?.length,1);assert.equal(v.floorLinks?.length,0);assert.equal(g.objects[0]!.name,"Altar");assert.equal(v.objects.length,0);
 assert.equal(g.mapAssets?.length,1);assert.equal(v.mapAssets?.length,0);assert.notEqual(g.objects[0]!.assetId,prop);assert.equal(g.objects[0]!.assetId,g.mapAssets![0]!.assetId);assert.equal(g.objects[0]!.rotation,90);assert.equal(g.objects[0]!.layer,"overlay");assert.deepEqual(targetAssets.getProp(g.objects[0]!.assetId!).bytes,propPng);
 assert.deepEqual(g.scene.atmosphere,atmosphere);assert.deepEqual(g.scene.terrainMaterials?.stone,material);assert.deepEqual(g.objects[0]?.material,material);assert.deepEqual(g.lights[0]?.appearance,appearance);
 assert.equal(g.scene.visionMode,"individual");assert.equal(v.scene.visionMode,"individual");
 assert.equal(g.scene.movementMode,"diagonal-1.5");assert.equal(v.scene.movementMode,"diagonal-1.5");
 assert.equal(g.scene.fog,true);assert.equal(v.scene.backgroundId,undefined);assert.notEqual(g.scene.backgroundId,asset);
 assert.deepEqual(targetAssets.get(g.scene.backgroundId!).bytes,jpeg);
 assert.equal(Object.keys(targetAssets.getTiles(g.scene.backgroundTilesId!,["0,0"])).length,1);
 await assert.rejects(()=>importCampaign(target,targetAssets,gm,archive),/must be empty/);
}
test("portable campaign archive retains native references, images and secret projection",async()=>{
 const root=mkdtempSync(join(tmpdir(),"loreforge-archive-")),source=new Store(":memory:"),target=new Store(":memory:");
 try{await check(source,target,new AssetStore(join(root,"source")),new AssetStore(join(root,"target")))}finally{source.close();target.close();rmSync(root,{recursive:true,force:true})}
});
test("SurrealDB import restores native graph transactionally",{skip:!process.env.SURREAL_TEST_URL,timeout:60000},async()=>{
 const root=mkdtempSync(join(tmpdir(),"loreforge-archive-")),cfg={url:process.env.SURREAL_TEST_URL!,username:"root",password:process.env.SURREAL_TEST_PASS!};
 const source=new Store(":memory:"),target=await SurrealStore.open({...cfg,database:"archive_"+randomUUID().replaceAll("-","").slice(0,20)});
 try{await check(source,target,new AssetStore(join(root,"source")),new AssetStore(join(root,"target")))}finally{source.close();await target.close();rmSync(root,{recursive:true,force:true})}
});
