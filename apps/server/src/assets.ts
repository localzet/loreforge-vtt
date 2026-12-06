import {mkdirSync,readdirSync,statSync,readFileSync,writeFileSync,unlinkSync} from "node:fs";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import {DomainError} from "./domain.js";
export const MAX_IMAGE_BYTES=5*1024*1024;
const MAX_TOTAL=128*1024*1024;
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
  const files=readdirSync(this.root).filter(n=>n.endsWith(".img"));
  if(files.length>=100||files.reduce((sum,n)=>sum+statSync(join(this.root,n)).size,0)+bytes.length>MAX_TOTAL)throw new DomainError(409,"Map image storage quota reached");
  const id=randomUUID();writeFileSync(this.path(id),bytes,{flag:"wx",mode:0o600});return id;
 }
 get(id:string){try{const bytes=readFileSync(this.path(id)),mime=imageType(bytes);if(!mime||bytes.length>MAX_IMAGE_BYTES)throw Error("Invalid image");return {bytes,mime}}catch{throw new DomainError(404,"Image not found")}}
 remove(id:string){try{unlinkSync(this.path(id))}catch{}}
}
