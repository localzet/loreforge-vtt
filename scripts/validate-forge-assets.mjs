import {readFileSync,statSync} from "node:fs";
import {join} from "node:path";
const root="apps/web/public/forge-assets",models=join(root,"models"),terrain=join(root,"terrain");
const keys=["chest","barrel","column","stairs","rocks","gate","trap","wood-support","banner","coin","dirt","floor-detail","floor","shield-rectangle","shield-round","stones","wall-half","wall-narrow","wall-opening","wall","weapon-spear","weapon-sword","wood-structure"];
const pngs=["stone","grass","water","difficult","wall","wood"];
const fail=message=>{throw new Error("Forge assets: "+message)};
const png=(path)=>{const b=readFileSync(path);if(b.length<33||!b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))fail("invalid PNG "+path)};
const license=readFileSync(join(root,"LICENSE.md"),"utf8");if(!license.includes("CC0 1.0"))fail("missing CC0 license");
const source=JSON.parse(readFileSync(join(models,"SOURCES.json"),"utf8"));if(source.license!=="CC0-1.0"||source.models.length!==keys.length)fail("source manifest or license mismatch");
for(const key of keys){
 const model=JSON.parse(readFileSync(join(models,key+".json"),"utf8")),sprite=readFileSync(join(models,key+".svg"),"utf8");
 const provenance=source.models.find(x=>x.key===key);if(!provenance||!/^([a-f0-9]{40})$/.test(provenance.blob)||!provenance.source.startsWith("3d/mini-dungeon/"))fail("missing or invalid provenance for "+key);
 if(!Array.isArray(model.positions)||!model.positions.length||model.positions.length%3)fail("invalid positions "+key);
 const vertices=model.positions.length/3;
 if(model.normals.length!==model.positions.length||model.uvs.length!==vertices*2||!model.indices.length||model.indices.length%3)fail("invalid vertex attributes "+key);
 if(!model.positions.every(Number.isFinite)||!model.normals.every(Number.isFinite)||!model.uvs.every(Number.isFinite))fail("non-finite vertex data "+key);
 if(!model.indices.every(i=>Number.isInteger(i)&&i>=0&&i<vertices))fail("invalid indices "+key);
 if(provenance.vertices!==vertices||provenance.triangles!==model.indices.length/3)fail("source geometry counts do not match "+key);
 if(!Array.isArray(model.bounds)||model.bounds.length!==3||!Number.isFinite(model.bounds[0])||model.bounds[0]<=0||!Number.isFinite(model.bounds[1])||model.bounds[1]<0||!Number.isFinite(model.bounds[2])||model.bounds[2]<=0)fail("invalid bounds "+key);
 if(!sprite.includes("<svg")||!sprite.includes("<path"))fail("invalid projected sprite "+key);
}
png(join(models,"colormap.png"));
for(const key of pngs)png(join(terrain,key+".png"));
for(const path of [join(models,"SOURCES.json"),join(root,"LICENSE.md"),...keys.flatMap(k=>[join(models,k+".json"),join(models,k+".svg")]),join(models,"colormap.png"),...pngs.map(k=>join(terrain,k+".png"))])if(!statSync(path).isFile())fail("missing file "+path);
process.stdout.write("Validated 23 CC0 meshes, 23 projected sprites, 7 textures and provenance.\n");
