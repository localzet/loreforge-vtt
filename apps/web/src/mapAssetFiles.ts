import {mapAssetPackSchema,mapAssetEntrySchema,MAX_MAP_ASSET_BYTES,mapAssetMime} from "@loreforge/contracts";
import type {MapAsset,MapAssetPack} from "@loreforge/contracts";
export async function makeAssetEntry(blob:Blob,metadata:Omit<MapAsset,"bytes"|"mime">):Promise<MapAssetPack["assets"][number]>{
 if(blob.size<1||blob.size>MAX_MAP_ASSET_BYTES)throw Error("Изображение должно быть не больше 512 КиБ");
 const mime=mapAssetMime.parse(blob.type),buffer=await blob.arrayBuffer(),bytes=new Uint8Array(buffer);
 let raw="";for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
 const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",buffer));
 return mapAssetEntrySchema.parse({asset:{...metadata,mime,bytes:bytes.length},base64:btoa(raw),sha256:Array.from(digest,x=>x.toString(16).padStart(2,"0")).join("")});
}
export async function uploadAssetPack(pack:MapAssetPack,access:string):Promise<Record<string,string>>{
 const data=JSON.stringify(mapAssetPackSchema.parse(pack));
 if(new Blob([data]).size>8*1024*1024)throw Error("Набор превышает 8 МиБ");
 const r=await fetch("/api/v1/map-assets",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},body:data});
 const result=await r.json();if(!r.ok)throw Error(result.error??"Ошибка импорта ассетов");
 return result.ids as Record<string,string>;
}
export async function fetchAsset(assetId:string,access:string,signal?:AbortSignal){
 const r=await fetch("/api/v1/map-assets/"+encodeURIComponent(assetId),{headers:{Authorization:"Bearer "+access},signal,cache:"no-store"});
 if(!r.ok)throw Error("Ассет недоступен");return r.blob();
}
export async function exportAssetPack(assets:MapAsset[],access:string):Promise<MapAssetPack>{
 const entries:MapAssetPack["assets"]=[];
 for(const a of assets){entries.push(await makeAssetEntry(await fetchAsset(a.assetId,access),a))}
 return mapAssetPackSchema.parse({format:"loreforge-map-assets",version:1,assets:entries});
}
