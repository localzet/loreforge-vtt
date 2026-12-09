import {MAX_MAP_ASSET_BYTES} from "@loreforge/contracts";
const allowed=new Set(["image/png","image/jpeg","image/webp"]);
const terrainBase:Record<string,string>={stone:"#81766a",grass:"#455b3b",water:"#226272",difficult:"#7a5938",wall:"#51483e"};
const encode=(canvas:HTMLCanvasElement,quality:number)=>new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob&&blob.type==="image/webp"?resolve(blob):reject(Error("WebP encoder unavailable")),"image/webp",quality));
/** Decode only bounded local raster input. Retain the source's alpha and aspect ratio.
 * Atlas mode uses the user's licensed seamless image for all 16 adjacency masks. */
export async function prepareRaster(file:File,atlas=false,terrain="stone"):Promise<Blob>{
 if(!allowed.has(file.type)||file.size<1||file.size>20*1024*1024)throw Error("PNG/JPEG/WebP, 1 байт – 20 МиБ");
 const bitmap=await createImageBitmap(file);
 try{
  if(bitmap.width>8192||bitmap.height>8192||bitmap.width*bitmap.height>32_000_000)throw Error("Исходник не больше 8192×8192 и 32 мегапикселей");
  if(!atlas&&file.size<=MAX_MAP_ASSET_BYTES&&bitmap.width<=4096&&bitmap.height<=4096)return file;
  const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");if(!ctx)throw Error("Canvas unavailable");
  for(const size of [2048,1536,1024,768,512,384,256]){
   const factor=Math.min(1,size/Math.max(bitmap.width,bitmap.height));
   canvas.width=atlas?size:Math.max(1,Math.round(bitmap.width*factor));canvas.height=atlas?size:Math.max(1,Math.round(bitmap.height*factor));
   if(atlas){
    const cell=size/4,fade=cell*.22,base=terrainBase[terrain]??terrainBase.stone;
    const rgb=[parseInt(base.slice(1,3),16),parseInt(base.slice(3,5),16),parseInt(base.slice(5,7),16)],opaque=`rgba(${rgb[0]},${rgb[1]},${rgb[2]},1)`,clear=`rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`;
    for(let i=0;i<16;i++){const x=i%4*cell,y=Math.floor(i/4)*cell;ctx.fillStyle=base;ctx.fillRect(x,y,cell,cell);ctx.drawImage(bitmap,x,y,cell,cell);
     const fadeEdge=(side:"top"|"right"|"bottom"|"left")=>{let gradient:CanvasGradient;if(side==="top"){gradient=ctx.createLinearGradient(0,y,0,y+fade);gradient.addColorStop(0,opaque);gradient.addColorStop(1,clear);ctx.fillStyle=gradient;ctx.fillRect(x,y,cell,fade)}else if(side==="right"){gradient=ctx.createLinearGradient(x+cell,y,x+cell-fade,y);gradient.addColorStop(0,opaque);gradient.addColorStop(1,clear);ctx.fillStyle=gradient;ctx.fillRect(x+cell-fade,y,fade,cell)}else if(side==="bottom"){gradient=ctx.createLinearGradient(0,y+cell,0,y+cell-fade);gradient.addColorStop(0,opaque);gradient.addColorStop(1,clear);ctx.fillStyle=gradient;ctx.fillRect(x,y+cell-fade,cell,fade)}else{gradient=ctx.createLinearGradient(x,y,x+fade,y);gradient.addColorStop(0,opaque);gradient.addColorStop(1,clear);ctx.fillStyle=gradient;ctx.fillRect(x,y,fade,cell)}};
     if(!(i&1))fadeEdge("top");if(!(i&2))fadeEdge("right");if(!(i&4))fadeEdge("bottom");if(!(i&8))fadeEdge("left");
    }
   }else ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   for(const q of [.9,.78,.62,.48]){const blob=await encode(canvas,q);if(blob.size<=MAX_MAP_ASSET_BYTES)return blob}
  }
  throw Error("Не удалось уложить ресурс в 512 КиБ");
 }finally{bitmap.close()}
}
