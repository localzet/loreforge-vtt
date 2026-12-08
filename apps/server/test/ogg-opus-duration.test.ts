import test from "node:test";
import assert from "node:assert/strict";
import {audioDurationMs} from "../src/audio-duration.js";
// 100 мс монотишины, сгенерировано FFmpeg/libopus; не внешний аудиоматериал.
const opus=Buffer.from("T2dnUwACAAAAAAAAAAD+TMuXAAAAAM9IQHIBE09wdXNIZWFkAQE4AYC7AAAAAABPZ2dTAAAAAAAAAAAAAP5My5cBAAAAZWNh9gE9T3B1c1RhZ3MMAAAATGF2ZjYxLjcuMTAzAQAAAB0AAABlbmNvZGVyPUxhdmM2MS4xOS4xMDEgbGlib3B1c09nZ1MABPgTAAAAAAAA/kzLlwIAAABL/cbnBgMDAwMDA/j//vj//vj//vj//vj//vj//g==","base64");
test("Ogg Opus duration accounts for pre-skip and final trimming",()=>{
 assert.equal(audioDurationMs(opus,"audio/ogg"),100);
 assert.equal(audioDurationMs(opus,"audio/mpeg"),undefined);
});
test("Ogg duration rejects corruption, truncation, chaining and unsupported streams",()=>{
 assert.equal(audioDurationMs(opus.subarray(0,-1),"audio/ogg"),undefined);
 assert.equal(audioDurationMs(Buffer.concat([opus,opus]),"audio/ogg"),undefined);
 const changed=Buffer.from(opus);changed[changed.length-1]=changed[changed.length-1]!^1;assert.equal(audioDurationMs(changed,"audio/ogg"),undefined);
 const header=Buffer.from(opus);header[28]=0;assert.equal(audioDurationMs(header,"audio/ogg"),undefined);
 const last=opus.lastIndexOf(Buffer.from("OggS")),forged=Buffer.from(opus);forged.writeBigInt64LE(480000n,last+6);
 // Пересчитываем CRC, чтобы проверка не ограничивалась только контрольной суммой.
 forged.writeUInt32LE(0,last+22);let crc=0;for(const value of forged.subarray(last)){crc^=value<<24;for(let i=0;i<8;i++)crc=(crc<<1)^((crc&0x80000000)?0x04c11db7:0)}
 forged.writeUInt32LE(crc>>>0,last+22);
 assert.equal(audioDurationMs(forged,"audio/ogg"),undefined);
});
