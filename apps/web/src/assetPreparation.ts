import {MAX_MAP_ASSET_BYTES} from "@loreforge/contracts";
const allowed=new Set(["image/png","image/jpeg","image/webp"]);
const encode=(canvas:HTMLCanvasElement,quality:number)=>new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob&&blob.type==="image/webp"?resolve(blob):reject(Error("WebP encoder unavailable")),"image/webp",quality));
/** Decode only bounded local raster input. Retain the source's alpha and aspect ratio.
 * Atlas mode uses the user's licensed seamless image for all 16 adjacency masks. */
export async function prepareRaster(file:File,atlas=false):Promise<Blob>{
 if(!allowed.has(file.type)||file.size<1||file.size>20*1024*1024)throw Error("PNG/JPEG/WebP, 1 байт – 20 МиБ");
 const bitmap=await createImageBitmap(file);
 try{
  if(bitmap.width>8192||bitmap.height>8192)throw Error("Исходник не больше 8192×8192");
  if(!atlas&&file.size<=MAX_MAP_ASSET_BYTES&&bitmap.width<=4096&&bitmap.height<=4096)return file;
  const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");if(!ctx)throw Error("Canvas unavailable");
  for(const size of [2048,1536,1024,768,512,384,256]){
   const factor=Math.min(1,size/Math.max(bitmap.width,bitmap.height));
   canvas.width=atlas?size:Math.max(1,Math.round(bitmap.width*factor));canvas.height=atlas?size:Math.max(1,Math.round(bitmap.height*factor));
   if(atlas){
    const cell=size/4;
    for(let i=0;i<16;i++){const x=i%4*cell,y=Math.floor(i/4)*cell;ctx.drawImage(bitmap,x,y,cell,cell);
     const edge=Math.max(1,cell*.035);ctx.fillStyle="#00000033";
     if(!(i&1))ctx.fillRect(x,y,cell,edge);if(!(i&2))ctx.fillRect(x+cell-edge,y,edge,cell);if(!(i&4))ctx.fillRect(x,y+cell-edge,cell,edge);if(!(i&8))ctx.fillRect(x,y,edge,cell);
    }
   }else ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   for(const q of [.9,.78,.62,.48]){const blob=await encode(canvas,q);if(blob.size<=MAX_MAP_ASSET_BYTES)return blob}
  }
  throw Error("Не удалось уложить ресурс в 512 КиБ");
 }finally{bitmap.close()}
}
