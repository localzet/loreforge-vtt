import {mkdirSync,readdirSync,statSync,readFileSync,writeFileSync,unlinkSync,renameSync,openSync,closeSync,fsyncSync} from "node:fs";
import {join} from "node:path";
import {randomUUID,createHash} from "node:crypto";
import {MAX_MAP_ASSET_BYTES} from "@loreforge/contracts";
import type {MapAssetPack} from "@loreforge/contracts";
import {DomainError} from "./domain.js";
import {propImageInfo} from "./prop-image.js";
export const MAX_AUDIO_BYTES=16*1024*1024;
export const MAX_IMAGE_BYTES=5*1024*1024;
const MAX_TOTAL=128*1024*1024;
export const MAX_TILE_PACK=8*1024*1024;
export type TileImage={x:number;y:number;jpeg:string};
const isId=(id:string)=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
export function imageType(bytes:Buffer):string|null{
 if(bytes.length>=24&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.toString("ascii",12,16)==="IHDR"){
  const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20);
  return w>0&&h>0&&w<=8192&&h<=8192?"image/png":null;
 }
 if(bytes.length>=4&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes.at(-2)===255&&bytes.at(-1)===217)return "image/jpeg";
 if(bytes.length>=16&&bytes.toString("ascii",0,4)==="RIFF"&&bytes.toString("ascii",8,12)==="WEBP"&&bytes.readUInt32LE(4)+8===bytes.length)return "image/webp";
 return null;
}
export function audioType(bytes:Buffer):"audio/mpeg"|"audio/ogg"|"audio/wav"|null{
 if(bytes.length<16)return null;
 if(bytes.toString("ascii",0,4)==="RIFF"&&bytes.toString("ascii",8,12)==="WAVE"&&bytes.readUInt32LE(4)+8===bytes.length)return "audio/wav";
 if(bytes.toString("ascii",0,4)==="OggS"&&bytes[4]===0)return "audio/ogg";
 if(bytes.toString("ascii",0,3)==="ID3"||bytes[0]===255&&((bytes[1]??0)&224)===224&&((bytes[1]??0)&6)!==0)return "audio/mpeg";
 return null;
}
export function mapAssetBytes(entry:MapAssetPack["assets"][number]){
 const b=Buffer.from(entry.base64,"base64");
 if(b.toString("base64")!==entry.base64||b.length!==entry.asset.bytes||b.length>MAX_MAP_ASSET_BYTES||propImageInfo(b)?.mime!==entry.asset.mime||createHash("sha256").update(b).digest("hex")!==entry.sha256)throw new DomainError(400,"Invalid map asset or checksum");
 return b;
}
export class AssetStore{
 constructor(private root:string){mkdirSync(root,{recursive:true,mode:0o700})}
 private path(id:string){if(!isId(id))throw new DomainError(404,"Image not found");return join(this.root,id+".img")}
 put(bytes:Buffer,mime:string){
  if(bytes.length>MAX_IMAGE_BYTES)throw new DomainError(413,"Image exceeds 5 MiB");
  if(imageType(bytes)!==mime)throw new DomainError(400,"Only valid PNG, JPEG or WebP images supported");
  const all=readdirSync(this.root).filter(n=>n.endsWith(".img")||n.endsWith(".tiles"));const files=all.filter(n=>n.endsWith(".img"));
  if(files.length>=100||all.reduce((sum,n)=>sum+statSync(join(this.root,n)).size,0)+bytes.length>MAX_TOTAL)throw new DomainError(409,"Map image storage quota reached");
  const id=randomUUID();writeFileSync(this.path(id),bytes,{flag:"wx",mode:0o600});return id;
 }
 get(id:string){try{const bytes=readFileSync(this.path(id)),mime=imageType(bytes);if(!mime||bytes.length>MAX_IMAGE_BYTES)throw Error("Invalid image");return {bytes,mime}}catch{throw new DomainError(404,"Image not found")}}
 private propPath(id:string){if(!isId(id))throw new DomainError(404,"Map asset not found");return join(this.root,id+".prop")}
 putProp(bytes:Buffer,mime:string){return this.putProps([{bytes,mime}])[0]!}
 /** Validate and reserve the entire batch before writing. Roll back only paths
  * exclusively created by this invocation, before publishing any metadata. */
 putProps(entries:readonly {bytes:Buffer;mime:string}[]){
  if(!entries.length)return [];
  if(entries.length>256)throw new DomainError(409,"Map asset storage quota reached");
  for(const {bytes,mime} of entries){
   if(bytes.length>MAX_MAP_ASSET_BYTES)throw new DomainError(413,"Map asset exceeds 512 KiB");
   if(propImageInfo(bytes)?.mime!==mime)throw new DomainError(400,"Invalid or oversized static map asset image");
  }
  const files=readdirSync(this.root).filter(n=>n.endsWith(".prop"));
  if(files.length+entries.length>256||files.reduce((sum,n)=>sum+statSync(join(this.root,n)).size,0)+entries.reduce((sum,e)=>sum+e.bytes.length,0)>64*1024*1024)throw new DomainError(409,"Map asset storage quota reached");
  const created:{id:string;path:string}[]=[];
  try{
   for(const {bytes} of entries){
    const id=randomUUID(),path=this.propPath(id),fd=openSync(path,"wx",0o600);
    created.push({id,path});
    try{writeFileSync(fd,bytes);fsyncSync(fd)}finally{closeSync(fd)}
   }
   return created.map(e=>e.id);
  }catch(error){
   // No metadata write has begun. Never unlink a path that we did not create.
   for(const {path} of created)try{unlinkSync(path)}catch{/* operator may need to remove inaccessible orphan */}
   throw error;
  }
 }
 getProp(id:string){try{const bytes=readFileSync(this.propPath(id)),mime=propImageInfo(bytes)?.mime;if(!mime||bytes.length>MAX_MAP_ASSET_BYTES)throw Error("Invalid image");return {bytes,mime}}catch{throw new DomainError(404,"Map asset not found")}}
 private audioPath(id:string){if(!isId(id))throw new DomainError(404,"Audio not found");return join(this.root,id+".audio")}
 putAudio(bytes:Buffer,mime:string){
  if(bytes.length>MAX_AUDIO_BYTES)throw new DomainError(413,"Audio exceeds 16 MiB");
  if(audioType(bytes)!==mime)throw new DomainError(400,"Only MP3, Ogg and WAV audio supported");
  const files=readdirSync(this.root).filter(n=>n.endsWith(".audio"));
  if(files.length>=32||files.reduce((sum,n)=>sum+statSync(join(this.root,n)).size,0)+bytes.length>128*1024*1024)throw new DomainError(409,"Audio storage quota reached");
  const id=randomUUID();writeFileSync(this.audioPath(id),bytes,{flag:"wx",mode:0o600});return id;
 }
 getAudio(id:string){try{const bytes=readFileSync(this.audioPath(id)),mime=audioType(bytes);if(!mime||bytes.length>MAX_AUDIO_BYTES)throw Error("Invalid audio");return {bytes,mime}}catch{throw new DomainError(404,"Audio not found")}}
 removeAudio(id:string){try{unlinkSync(this.audioPath(id))}catch{}}
 private tilePath(id:string){return this.path(id)+".tiles"}
 putTiles(id:string,width:number,height:number,tiles:TileImage[]){
  this.get(id);
  if(tiles.length!==width*height)throw new DomainError(400,"Incomplete map tile set");
  const map:Record<string,string>={};
  for(const tile of tiles){
   const key=tile.x+","+tile.y;
   if(tile.x<0||tile.y<0||tile.x>=width||tile.y>=height||key in map)throw new DomainError(400,"Invalid map tile coordinate");
   const bytes=Buffer.from(tile.jpeg,"base64");
   if(bytes.length>8192||imageType(bytes)!=="image/jpeg"||bytes.toString("base64")!==tile.jpeg)throw new DomainError(400,"Invalid map tile image");
   map[key]=tile.jpeg;
  }
  const raw=JSON.stringify(map),path=this.tilePath(id);
  const bytes=Buffer.byteLength(raw);
  if(bytes>MAX_TILE_PACK)throw new DomainError(413,"Map tiles exceed quota");
  const usage=readdirSync(this.root).filter(n=>n.endsWith(".img")||n.endsWith(".tiles")).reduce((sum,n)=>sum+statSync(join(this.root,n)).size,0);
  if(usage+bytes>MAX_TOTAL)throw new DomainError(409,"Map image storage quota reached");
  // Tile sets are immutable. Replacing an asset always creates a fresh ID.
  try{writeFileSync(path,raw,{flag:"wx",mode:0o600})}catch(e){if((e as NodeJS.ErrnoException).code==="EEXIST")throw new DomainError(409,"Map tiles already uploaded");throw e}
 }
 getTiles(id:string,keys:string[]):Record<string,string>{
  try{const map=JSON.parse(readFileSync(this.tilePath(id),"utf8")) as Record<string,string>;
   return Object.fromEntries(keys.flatMap(k=>typeof map[k]==="string"?[[k,map[k]]]:[]));
  }catch{throw new DomainError(404,"Map tiles unavailable")}
 }
 remove(id:string){try{unlinkSync(this.path(id))}catch{}}
}
