import test from "node:test";
import assert from "node:assert/strict";
import {audioDurationMs} from "../src/audio-duration.js";
function wav(size=16000){
 const b=Buffer.alloc(44+size+(size%2));
 b.write("RIFF",0);b.writeUInt32LE(b.length-8,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(size,40);return b;
}
test("PCM WAV duration derives from complete frames and sample rate",()=>{
 assert.equal(audioDurationMs(wav(),"audio/wav"),1000);
 assert.equal(audioDurationMs(wav(2),"audio/wav"),1);
 const original=wav(),junk=Buffer.alloc(10);junk.write("JUNK",0);junk.writeUInt32LE(1,4);
 const withChunk=Buffer.concat([original.subarray(0,12),junk,original.subarray(12)]);withChunk.writeUInt32LE(withChunk.length-8,4);
 assert.equal(audioDurationMs(withChunk,"audio/wav"),1000);
});
test("unknown codecs, truncation, forged headers and incomplete frames have no duration",()=>{
 assert.equal(audioDurationMs(wav(),"audio/mpeg"),undefined);
 assert.equal(audioDurationMs(wav().subarray(0,45),"audio/wav"),undefined);
 assert.equal(audioDurationMs(wav(3),"audio/wav"),undefined);
 assert.equal(audioDurationMs(wav(0),"audio/wav"),undefined);
 for(const [offset,value] of [[4,0],[24,0],[28,1],[40,0xffffffff]] as const){const b=wav();b.writeUInt32LE(value,offset);assert.equal(audioDurationMs(b,"audio/wav"),undefined)}
 const compressed=wav();compressed.writeUInt16LE(3,20);assert.equal(audioDurationMs(compressed,"audio/wav"),undefined);
 const duplicate=Buffer.concat([wav(),wav().subarray(36)]);duplicate.writeUInt32LE(duplicate.length-8,4);assert.equal(audioDurationMs(duplicate,"audio/wav"),undefined);
});
