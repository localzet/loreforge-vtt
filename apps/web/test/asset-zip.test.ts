import test from "node:test";
import assert from "node:assert/strict";
import {deflateRawSync} from "node:zlib";
import {readAssetZip,parseAssetZip} from "../src/assetZip";
function crc32(bytes:Buffer){let crc=0xffffffff;for(const b of bytes){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}return (crc^0xffffffff)>>>0}
function zip(rows:{name:string;bytes:Buffer;deflate?:boolean;declaredSize?:number;crc?:number}[]){
 const locals:Buffer[]=[],central:Buffer[]=[];let offset=0;
 for(const row of rows){
  const name=Buffer.from(row.name),packed=row.deflate?deflateRawSync(row.bytes):row.bytes,method=row.deflate?8:0,crc=row.crc??crc32(row.bytes),size=row.declaredSize??row.bytes.length;
  const l=Buffer.alloc(30),c=Buffer.alloc(46);l.writeUInt32LE(0x04034b50);l.writeUInt16LE(20,4);l.writeUInt16LE(0x800,6);l.writeUInt16LE(method,8);l.writeUInt32LE(crc,14);l.writeUInt32LE(packed.length,18);l.writeUInt32LE(size,22);l.writeUInt16LE(name.length,26);
  c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(0x800,8);c.writeUInt16LE(method,10);c.writeUInt32LE(crc,16);c.writeUInt32LE(packed.length,20);c.writeUInt32LE(size,24);c.writeUInt16LE(name.length,28);c.writeUInt32LE(offset,42);
  locals.push(l,name,packed);central.push(c,name);offset+=l.length+name.length+packed.length;
 }
 const cd=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(rows.length,8);end.writeUInt16LE(rows.length,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);
 return Uint8Array.from(Buffer.concat([...locals,cd,end])).buffer;
}
test("ZIP importer supports stored and deflated files with manifest provenance",async()=>{
 const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf5sAAAAASUVORK5CYII=","base64"),manifest={format:"loreforge-map-assets-zip",version:1,assets:[{file:"assets/rug.png",name:"Rug",author:"Author",license:"CC0-1.0",category:"Props",tags:[],width:1,height:1}]};
 const input=zip([{name:"manifest.json",bytes:Buffer.from(JSON.stringify(manifest)),deflate:true},{name:"assets/rug.png",bytes:png}]);
 const pack=await parseAssetZip(new Blob([input]));assert.equal(pack.assets[0]!.asset.license,"CC0-1.0");assert.equal(pack.assets[0]!.base64,png.toString("base64"));
});
test("ZIP rejects traversal, duplicate paths, bad CRC, oversized inflation and absent manifest",async()=>{
 const b=Buffer.from("abc");for(const rows of [[{name:"../bad.png",bytes:b}],[{name:"a.png",bytes:b},{name:"A.png",bytes:b}],[{name:"a.png",bytes:b,crc:0}],[{name:"a.png",bytes:Buffer.alloc(10000),deflate:true,declaredSize:1}],[{name:"a.png",bytes:Buffer.alloc(524289)}]])await assert.rejects(()=>readAssetZip(zip(rows)));
 await assert.rejects(()=>parseAssetZip(new Blob([zip([{name:"a.png",bytes:b}])])),/manifest/);
});

test("manifest-free ZIP requires explicit provenance, uses image filenames and rejects unrelated files",async()=>{
 const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf5sAAAAASUVORK5CYII=","base64"),defaults={name:"Imported",author:"Author",license:"CC0-1.0",category:"Props",tags:[],width:1,height:1};
 const pack=await parseAssetZip(new Blob([zip([{name:"assets/rug.png",bytes:png}])]),defaults);assert.equal(pack.assets[0]!.asset.name,"rug");assert.equal(pack.assets[0]!.asset.license,"CC0-1.0");
 await assert.rejects(()=>parseAssetZip(new Blob([zip([{name:"assets/rug.png",bytes:png},{name:"readme.txt",bytes:Buffer.from("readme")}])]),defaults));
 await assert.rejects(()=>parseAssetZip(new Blob([zip([{name:"assets/rug.png",bytes:png}])]),{...defaults,license:""}));
});
