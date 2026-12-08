/** Bounded header checks for newly uploaded static raster map props.
 * Not a full codec or malware validator. No decompression is performed here. */
const PNG=[137,80,78,71,13,10,26,10];
type Info={mime:"image/png"|"image/jpeg"|"image/webp";width:number;height:number};
const SOF=new Set([0xc0,0xc1,0xc2]);
function bounded(mime:Info["mime"],width:number,height:number):Info|null{
 return width>0&&height>0&&width<=4096&&height<=4096&&width*height<=16_777_216?{mime,width,height}:null;
}
export function propImageInfo(bytes:Uint8Array):Info|null{
 if(bytes.length<12||bytes.length>512*1024)return null;
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),end=bytes.length;
 const u16=(p:number)=>v.getUint16(p,true),u32=(p:number)=>v.getUint32(p,true),be16=(p:number)=>v.getUint16(p),be32=(p:number)=>v.getUint32(p),ascii=(p:number,n:number)=>String.fromCharCode(...bytes.subarray(p,p+n));
 if(PNG.every((b,i)=>bytes[i]===b)){
  if(end<33||be32(8)!==13||ascii(12,4)!=="IHDR")return null;
  const info=bounded("image/png",be32(16),be32(20));if(!info)return null;
  let p=8,foundData=false;
  while(p+12<=end){
   const n=be32(p),kind=ascii(p+4,4),next=p+12+n;if(next>end)return null;
   if(kind==="acTL"||kind==="fcTL"||kind==="fdAT"||kind==="IHDR"&&p!==8)return null;
   if(kind==="IDAT")foundData=true;
   if(kind==="IEND")return n===0&&foundData&&next===end?info:null;
   p=next;
  }
  return null;
 }
 if(bytes[0]===0xff&&bytes[1]===0xd8&&bytes[end-2]===0xff&&bytes[end-1]===0xd9){
  let p=2,info:Info|null=null;
  while(p<end-2){
   if(bytes[p++]!==0xff)return null;
   while(p<end&&bytes[p]===0xff)p++;
   const marker=bytes[p++]!;
   if(marker===0xda){
    if(p+2>end)return null;
    const length=be16(p);return info&&length>=6&&p+length<end-2?info:null;
   }
   if(marker===0||marker===0xd8||marker===0xd9||marker>=0xd0&&marker<=0xd7||marker===1||p+2>end)return null;
   const length=be16(p);if(length<2||p+length>end)return null;
   if(SOF.has(marker)){
    if(info||length<8||bytes[p+2]!==8)return null;
    const components=bytes[p+7]!;
    if(![1,3,4].includes(components)||length!==8+3*components)return null;
    info=bounded("image/jpeg",be16(p+5),be16(p+3));if(!info)return null;
   }else if(marker>=0xc0&&marker<=0xcf&&![0xc4,0xc8,0xcc].includes(marker))return null;
   p+=length;
  }
  return null;
 }
 if(ascii(0,4)==="RIFF"&&ascii(8,4)==="WEBP"&&u32(4)+8===end){
  let p=12,canvas:Info|null=null,frame:Info|null=null;
  while(p+8<=end){
   const kind=ascii(p,4),n=u32(p+4),start=p+8,next=start+n+(n&1);
   if(next>end)return null;
   if(kind==="ANIM"||kind==="ANMF")return null;
   if(kind==="VP8X"){
    if(p!==12||canvas||n!==10||(bytes[start]!&2)!==0)return null;
    const w=1+bytes[start+4]!+(bytes[start+5]!<<8)+(bytes[start+6]!<<16),h=1+bytes[start+7]!+(bytes[start+8]!<<8)+(bytes[start+9]!<<16);
    canvas=bounded("image/webp",w,h);if(!canvas)return null;
   }
   if(kind==="VP8 "){
    if(frame||n<10||(bytes[start]!&1)!==0||bytes[start+3]!==0x9d||bytes[start+4]!==1||bytes[start+5]!==0x2a)return null;
    frame=bounded("image/webp",u16(start+6)&0x3fff,u16(start+8)&0x3fff);if(!frame)return null;
   }
   if(kind==="VP8L"){
    if(frame||n<5||bytes[start]!==0x2f)return null;
    const bits=u32(start+1);if((bits>>>29)!==0)return null;
    frame=bounded("image/webp",(bits&0x3fff)+1,((bits>>>14)&0x3fff)+1);if(!frame)return null;
   }
   p=next;
  }
  return p===end&&frame&&(!canvas||canvas.width===frame.width&&canvas.height===frame.height)?frame:null;
 }
 return null;
}
