// RFC 3533, RFC 7845 и RFC 6716: CRC страниц и шкала времени Opus (48 кГц).
// Консервативный профиль: один поток, mono/stereo, без продолжения пакета между страницами.
const crcTable=Uint32Array.from({length:256},(_,i)=>{
 let crc=i<<24;for(let j=0;j<8;j++)crc=(crc<<1)^((crc&0x80000000)?0x04c11db7:0);return crc>>>0;
});
function pageCrc(b:Buffer,start:number,end:number){
 let crc=0;for(let i=start;i<end;i++){const value=i>=start+22&&i<start+26?0:b[i]!;crc=((crc<<8)^crcTable[((crc>>>24)^value)&255]!)>>>0}return crc;
}
function packetSamples(packet:Buffer):number|undefined{
 if(!packet.length)return undefined;
 const toc=packet[0]!,config=toc>>>3,code=toc&3;
 const frame=config<12?[480,960,1920,2880][config%4]!:config<16?[480,960][config%2]!:[120,240,480,960][config%4]!;
 let count=1,offset=1,end=packet.length;
 const size=()=>{if(offset>=end)return undefined;const first=packet[offset++]!;if(first<252)return first;if(offset>=end)return undefined;return first+4*packet[offset++]!};
 if(code===0){if(end-offset>1275)return undefined}
 else if(code===1){count=2;if((end-offset)%2||(end-offset)/2>1275)return undefined}
 else if(code===2){count=2;const first=size();if(first===undefined||first>end-offset||end-offset-first>1275)return undefined}
 else{
  if(offset>=end)return undefined;const control=packet[offset++]!;count=control&63;
  if(!count||count*frame>5760)return undefined;
  if(control&64){let padding=0,value:number;do{if(offset>=end)return undefined;value=packet[offset++]!;padding+=value===255?254:value;if(padding>end-offset)return undefined}while(value===255);end-=padding}
  if(control&128){let total=0;for(let i=1;i<count;i++){const n=size();if(n===undefined)return undefined;total+=n}if(total>end-offset||end-offset-total>1275)return undefined}
  else if((end-offset)%count||(end-offset)/count>1275)return undefined;
 }
 return count*frame<=5760?count*frame:undefined;
}
function tagsValid(packet:Buffer){
 if(packet.length<16||packet.toString("ascii",0,8)!=="OpusTags")return false;
 let offset=8;const vendor=packet.readUInt32LE(offset);offset+=4;
 if(vendor>packet.length-offset-4)return false;offset+=vendor;
 const count=packet.readUInt32LE(offset);offset+=4;if(count>4096)return false;
 for(let i=0;i<count;i++){if(offset+4>packet.length)return false;const size=packet.readUInt32LE(offset);offset+=4;if(size>packet.length-offset)return false;offset+=size}
 return true;
}
export function oggOpusDurationMs(bytes:Buffer):number|undefined{
 if(bytes.length>16*1024*1024)return undefined;
 let offset=0,sequence=0,serial=0,preSkip=0,headers=0,samples=0,previousGranule=0;
 while(offset+27<=bytes.length){
  if(sequence>=65536||bytes.toString("ascii",offset,offset+4)!=="OggS"||bytes[offset+4]!==0)return undefined;
  const flags=bytes[offset+5]!,granule=bytes.readBigInt64LE(offset+6),stream=bytes.readUInt32LE(offset+14),seq=bytes.readUInt32LE(offset+18),segments=bytes[offset+26]!;
  if(flags&~6||seq!==sequence||!segments||(sequence===0?flags!==2:!!(flags&2)))return undefined;
  if(sequence===0)serial=stream;else if(stream!==serial)return undefined;
  const body=offset+27+segments;if(body>bytes.length)return undefined;
  let end=body;for(let i=offset+27;i<body;i++)end+=bytes[i]!;
  if(end>bytes.length||pageCrc(bytes,offset,end)!==bytes.readUInt32LE(offset+22))return undefined;
  let cursor=body,start=body,pagePackets=0,lastSamples=0;
  const before=samples;
  for(let i=offset+27;i<body;i++){
   const lace=bytes[i]!;cursor+=lace;if(lace===255)continue;
   const packet=bytes.subarray(start,cursor);start=cursor;pagePackets++;
   if(headers===0){
    if(sequence!==0||packet.length!==19||packet.toString("ascii",0,8)!=="OpusHead"||packet[8]!==1||![1,2].includes(packet[9]!)||packet[18]!==0)return undefined;
    preSkip=packet.readUInt16LE(10);headers++;
   }else if(headers===1){
    if(sequence!==1||!tagsValid(packet))return undefined;headers++;
   }else{
    const n=packetSamples(packet);if(n===undefined)return undefined;samples+=n;lastSamples=n;
    if(samples>86400000*48+65535)return undefined;
   }
  }
  if(start!==end||!pagePackets)return undefined;
  if(sequence<2){if(pagePackets!==1||granule!==0n||flags&4)return undefined}
  else{
   if(!lastSamples||granule<BigInt(previousGranule)||granule>BigInt(samples))return undefined;
   if(flags&4){
    // Конечный гранул может обрезать только последний пакет; начало потока нулевое.
    if(end!==bytes.length||granule<BigInt(before)||granule<=BigInt(samples-lastSamples)||granule<=BigInt(preSkip))return undefined;
    const duration=Math.ceil((Number(granule)-preSkip)/48);
    return duration>=1&&duration<=86400000?duration:undefined;
   }
   if(granule!==BigInt(samples))return undefined;
   previousGranule=Number(granule);
  }
  offset=end;sequence++;
 }
 return undefined;
}
