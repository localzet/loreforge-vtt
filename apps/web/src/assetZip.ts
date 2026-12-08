import {z} from "zod";
import {mapAssetMetadata,mapAssetPackSchema,MAX_MAP_ASSET_BYTES} from "@loreforge/contracts";
import type {MapAssetPack} from "@loreforge/contracts";
import {makeAssetEntry} from "./mapAssetFiles";
const MAX_ZIP=8*1024*1024,MAX_EXPANDED=5*1024*1024,MAX_MANIFEST=128*1024;
const utf8=new TextDecoder("utf-8",{fatal:true});
const bad=(message:string):never=>{throw Error("ZIP: "+message)};
function safePath(name:string){
 if(!name||name.length>240||name.startsWith("/")||name.includes("\\")||name.includes(":")||/[\x00-\x1f\x7f]/.test(name)||name.split("/").some(part=>!part||part==="."||part===".."))bad("недопустимый путь");
 return name;
}
function crc32(bytes:Uint8Array){let crc=0xffffffff;for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}return (crc^0xffffffff)>>>0}
type Entry={name:string;offset:number;compressed:number;size:number;crc:number;method:number;flags:number};
/** Deliberately limited ZIP reader: single disk, UTF-8/ASCII, stored or raw
 * deflate, no encryption/ZIP64, no filesystem extraction. Bound the inflated
 * stream itself rather than trusting lengths provided by an archive. */
export async function readAssetZip(input:ArrayBuffer):Promise<Map<string,Uint8Array<ArrayBuffer>>>{
 if(input.byteLength<22||input.byteLength>MAX_ZIP)bad("размер архива вне лимита");
 const v=new DataView(input),bytes=new Uint8Array(input),end=input.byteLength;
 const u16=(p:number)=>v.getUint16(p,true),u32=(p:number)=>v.getUint32(p,true);
 let e=-1;for(let p=end-22;p>=Math.max(0,end-22-65535);p--)if(u32(p)===0x06054b50&&p+22+u16(p+20)===end){e=p;break}
 if(e<0)bad("нет центрального каталога");
 const count=u16(e+10),size=u32(e+12),start=u32(e+16);
 if(u16(e+4)||u16(e+6)||u16(e+8)!==count||count<1||count>128||start+size!==e)bad("неподдерживаемая структура каталога");
 const entries:Entry[]=[],names=new Set<string>();let at=start,total=0,fileCount=0;
 for(let i=0;i<count;i++){
  if(at+46>e||u32(at)!==0x02014b50)bad("повреждён каталог");
  const flags=u16(at+8),method=u16(at+10),crc=u32(at+16),compressed=u32(at+20),length=u32(at+24),n=u16(at+28),extra=u16(at+30),comment=u16(at+32),offset=u32(at+42),next=at+46+n+extra+comment;
  if(next>e||!n||u16(at+34)!==0||(flags&~0x080e)!==0||![0,8].includes(method))bad("неподдерживаемое сжатие или флаги");
  const raw=utf8.decode(bytes.subarray(at+46,at+46+n)),dir=raw.endsWith("/"),name=safePath(dir?raw.slice(0,-1):raw);
  const unixMode=u32(at+38)>>>16;if((unixMode&0xf000)===0xa000)bad("символические ссылки запрещены");
  const key=name.toLocaleLowerCase("en-US");if(names.has(key))bad("повторяющийся путь");names.add(key);
  if(offset+30>start||u32(offset)!==0x04034b50||u16(offset+6)!==flags||u16(offset+8)!==method)bad("локальный заголовок не совпадает");
  const ln=u16(offset+26),le=u16(offset+28),data=offset+30+ln+le;
  if(data+compressed>start||utf8.decode(bytes.subarray(offset+30,offset+30+ln))!==raw)bad("границы файла или имя повреждены");
  if(!(flags&8)&&(u32(offset+14)!==crc||u32(offset+18)!==compressed||u32(offset+22)!==length))bad("размеры заголовков не совпадают");
  if(dir){if(length!==0||compressed!==0&&method===0)bad("неверная запись каталога")}
  else{
   fileCount++;total+=length;
   if(fileCount>33||!length||length>(name==="manifest.json"?MAX_MANIFEST:MAX_MAP_ASSET_BYTES)||total>MAX_EXPANDED)bad("превышен лимит распакованных данных");
   entries.push({name,offset:data,compressed,size:length,crc,method,flags});
  }
  at=next;
 }
 if(at!==e)bad("лишние данные каталога");
 const sorted=[...entries].sort((a,b)=>a.offset-b.offset);
 for(let i=1;i<sorted.length;i++)if(sorted[i]!.offset<sorted[i-1]!.offset+sorted[i-1]!.compressed)bad("пересекающиеся записи");
 const result=new Map<string,Uint8Array<ArrayBuffer>>();
 for(const entry of entries){
  const packed=bytes.slice(entry.offset,entry.offset+entry.compressed);
  let plain:Uint8Array<ArrayBuffer>;
  if(entry.method===0){if(packed.length!==entry.size)bad("размер несжатого файла не совпадает");plain=packed}
  else{
   const reader=new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
   plain=new Uint8Array(entry.size);let used=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;if(used+value.byteLength>plain.length)bad("превышен размер при распаковке");plain.set(value,used);used+=value.byteLength}if(used!==plain.length)bad("неполная распаковка")}
   finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
  }
  if(crc32(plain)!==entry.crc)bad("CRC32 не совпадает");
  result.set(entry.name,plain);
 }
 return result;
}
const manifest=z.object({format:z.literal("loreforge-map-assets-zip"),version:z.literal(1),assets:z.array(mapAssetMetadata.extend({file:z.string().min(1).max(240),sha256:z.string().regex(/^[0-9a-f]{64}$/).optional()}).strict()).min(1).max(32)}).strict();
function mimeOf(name:string){if(/\.png$/i.test(name))return "image/png";if(/\.jpe?g$/i.test(name))return "image/jpeg";if(/\.webp$/i.test(name))return "image/webp";return bad("поддерживаются только PNG, JPEG, WebP")}
export async function parseAssetZip(file:Blob,defaults?:z.infer<typeof mapAssetMetadata>):Promise<MapAssetPack>{
 if(file.size>MAX_ZIP)bad("архив превышает 8 МиБ");
 const entries=await readAssetZip(await file.arrayBuffer()),raw=entries.get("manifest.json");
 if(!raw){
  if(!defaults)throw Error("ZIP: необходим manifest.json в корне или явно заданные автор и лицензия");
  const metadata=mapAssetMetadata.parse(defaults),assets:MapAssetPack["assets"]=[];
  for(const [name,bytes] of entries){const mime=mimeOf(name);assets.push(await makeAssetEntry(new Blob([bytes],{type:mime}),{...metadata,name:name.split("/").at(-1)!.replace(/\.[^.]+$/,"").slice(0,120),assetId:crypto.randomUUID()}))}
  return mapAssetPackSchema.parse({format:"loreforge-map-assets",version:1,assets});
 }
 const parsed=manifest.parse(JSON.parse(utf8.decode(raw))),used=new Set(["manifest.json"]),assets:MapAssetPack["assets"]=[];
 for(const item of parsed.assets){
  const {file:name,sha256,...metadata}=item;safePath(name);const bytes=entries.get(name);
  if(used.has(name)||!bytes)throw Error("ZIP: отсутствующий или повторяющийся файл "+name);
  used.add(name);const entry=await makeAssetEntry(new Blob([bytes],{type:mimeOf(name)}),{...metadata,assetId:crypto.randomUUID()});
  if(sha256&&sha256!==entry.sha256)bad("SHA-256 не совпадает");
  assets.push(entry);
 }
 if(used.size!==entries.size)bad("архив содержит файлы вне манифеста");
 return mapAssetPackSchema.parse({format:"loreforge-map-assets",version:1,assets});
}
