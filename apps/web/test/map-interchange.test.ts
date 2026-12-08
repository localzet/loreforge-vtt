import test from "node:test";
import assert from "node:assert/strict";
import {parseMapFile,toPortableMap} from "../src/mapInterchange";
const uvtt={format:.3,resolution:{map_origin:{x:2,y:3},map_size:{x:8,y:6},pixels_per_grid:100},line_of_sight:[[{x:2.5,y:3},{x:2.5,y:9}]],portals:[{bounds:[{x:3,y:4},{x:4,y:4}],closed:false}],lights:[{position:{x:4.5,y:5.5},range:3.2}],image:"iVBORw0KGgo="};
test("UVTT converts fractional coordinates and crop origin, preserves portal state",()=>{
 const r=parseMapFile(uvtt,"Dungeon");
 assert.equal(r.file.map.width,8);assert.equal(r.file.map.walls[0]!.ax,.5);assert.equal(r.file.map.walls[0]!.by,6);
 assert.equal(r.file.map.walls[1]!.open,true);assert.equal(r.file.map.lights[0]!.x,2);assert.equal(r.file.background!.mime,"image/png");
 assert.deepEqual(parseMapFile(r.file,"ignored").file,r.file);
});
test("UVTT rejects geometry outside bounds, malformed images and unsupported format",()=>{
 assert.throws(()=>parseMapFile({...uvtt,line_of_sight:[[{x:1,y:3},{x:2,y:3}]]},"Bad"));
 assert.throws(()=>parseMapFile({...uvtt,image:"not an image"},"Bad"));
 assert.throws(()=>parseMapFile({...uvtt,format:2},"Bad"));
});

test("portable map rejects unresolved terrain atlas references",()=>{
 const raw={map:{format:"loreforge-map",version:1,name:"Test",width:5,height:5,cellFeet:5,visionRadius:1,tiles:[],walls:[],lights:[],objects:[],terrainArt:{style:"textured",atlases:[{terrain:"grass",assetId:"00000000-0000-4000-8000-000000000022"}]}}};
 assert.throws(()=>parseMapFile(raw,"test"));
 assert.equal(parseMapFile({...raw,map:{...raw.map,terrainArt:{style:"textured",atlases:[]}}},"test").file.map.terrainArt?.style,"textured");
});
