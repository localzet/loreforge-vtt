import {mkdirSync,readdirSync,statSync,readFileSync,writeFileSync,unlinkSync,renameSync} from "node:fs";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import {DomainError} from "./domain.js";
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
