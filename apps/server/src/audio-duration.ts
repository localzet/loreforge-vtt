import {oggOpusDurationMs} from "./ogg-opus-duration.js";
/**
 * Консервативная длительность RIFF/WAVE PCM. Не декодируем и не доверяем
 * клиентским метаданным. Неизвестный формат остаётся доступен вручную.
 */
export function audioDurationMs(bytes:Buffer,mime:string):number|undefined{
 if(mime==="audio/ogg")return oggOpusDurationMs(bytes);
 if(mime!=="audio/wav"||bytes.length<44||bytes.toString("ascii",0,4)!=="RIFF"||bytes.toString("ascii",8,12)!=="WAVE"||bytes.readUInt32LE(4)+8!==bytes.length)return undefined;
 let format=false,dataSize:number|undefined,rate=0,align=0,offset=12,chunks=0;
 while(offset+8<=bytes.length){
  if(++chunks>4096)return undefined;
  const kind=bytes.toString("ascii",offset,offset+4),size=bytes.readUInt32LE(offset+4),start=offset+8,end=start+size,next=end+(size%2);
  if(next>bytes.length)return undefined;
  if(kind==="fmt "){
   if(format||size!==16||bytes.readUInt16LE(start)!==1)return undefined;
   const channels=bytes.readUInt16LE(start+2),sampleRate=bytes.readUInt32LE(start+4),byteRate=bytes.readUInt32LE(start+8),block=bytes.readUInt16LE(start+12),bits=bytes.readUInt16LE(start+14);
   if(channels<1||channels>8||sampleRate<8000||sampleRate>192000||![8,16,24,32].includes(bits)||block!==channels*bits/8||byteRate!==sampleRate*block)return undefined;
   format=true;rate=byteRate;align=block;
  }else if(kind==="data"){
   if(!format||dataSize!==undefined||size===0)return undefined;
   dataSize=size;
  }
  offset=next;
 }
 if(offset!==bytes.length||!format||dataSize===undefined||dataSize%align!==0)return undefined;
 const duration=Math.ceil(dataSize*1000/rate);
 return duration>=1&&duration<=86400000?duration:undefined;
}
