import test from "node:test";
import assert from "node:assert/strict";
import {propImageInfo} from "../src/prop-image.js";
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf5sAAAAASUVORK5CYII=","base64");
function jpeg(w:number,h:number){
 const sof=Buffer.from([255,192,0,11,8,h>>8,h&255,w>>8,w&255,1,1,17,0]);
 return Buffer.concat([Buffer.from([255,216]),sof,Buffer.from([255,218,0,8,1,1,0,0,63,0,1,255,217])]);
}
function webp(w:number,h:number){
 const b=Buffer.alloc(26);b.write("RIFF",0);b.writeUInt32LE(18,4);b.write("WEBPVP8L",8);b.writeUInt32LE(5,16);b[20]=47;b.writeUInt32LE(((h-1)<<14)|(w-1),21);return b;
}
test("static prop image header limits cover PNG, JPEG and WebP",()=>{
 assert.deepEqual(propImageInfo(png),{mime:"image/png",width:1,height:1});
 assert.deepEqual(propImageInfo(jpeg(128,64)),{mime:"image/jpeg",width:128,height:64});
 assert.deepEqual(propImageInfo(webp(128,64)),{mime:"image/webp",width:128,height:64});
 const large=Buffer.from(png);large.writeUInt32BE(4097,16);
 for(const b of [large,jpeg(8192,1),webp(1,8192),png.subarray(0,33),Buffer.from([255,216,255,224,255,217]),webp(1,1).subarray(0,25),Buffer.alloc(512*1024+1)])assert.equal(propImageInfo(b),null);
});
test("reject animated PNG and WebP headers, mismatched canvas and malformed chunks",()=>{
 const ac=Buffer.alloc(20);ac.writeUInt32BE(8,0);ac.write("acTL",4);
 assert.equal(propImageInfo(Buffer.concat([png.subarray(0,33),ac,png.subarray(33)])),null);
 const extended=Buffer.alloc(18);extended.write("VP8X");extended.writeUInt32LE(10,4);extended[8]=2;
 const original=webp(1,1),animated=Buffer.concat([original.subarray(0,12),extended,original.subarray(12)]);animated.writeUInt32LE(animated.length-8,4);
 assert.equal(propImageInfo(animated),null);
 extended[8]=0;extended[12]=1;const mismatch=Buffer.concat([original.subarray(0,12),extended,original.subarray(12)]);mismatch.writeUInt32LE(mismatch.length-8,4);
 assert.equal(propImageInfo(mismatch),null);
 const truncated=Buffer.from(png);truncated.writeUInt32BE(0xffffffff,33);assert.equal(propImageInfo(truncated),null);
});
