// Explicit operator command. Only official SRD source documents; no runtime network dependency.
import {mkdir,rename,writeFile} from "node:fs/promises";
import {dirname,resolve} from "node:path";
import {compendiumPackSchema} from "@loreforge/contracts";
import type {CompendiumEntry,ContentKind} from "@loreforge/contracts";
const origin="https://api.open5e.com";
const sources=[{key:"srd-2014",edition:"dnd5e-2014"},{key:"srd-2024",edition:"dnd5e-2024"}] as const;
const endpoints:Record<string,ContentKind>={spells:"spell",creatures:"creature",items:"item",classes:"class",species:"species",backgrounds:"background",feats:"feat",conditions:"condition",rulesets:"rule"};
const obj=(x:unknown):Record<string,unknown>=>{if(typeof x!=="object"||x===null||Array.isArray(x))throw Error("Unexpected API object");return x as Record<string,unknown>};
const str=(x:unknown)=>typeof x==="string"?x:"";
async function request(url:URL){
 if(url.origin!==origin||!url.pathname.startsWith("/v2/"))throw Error("Unexpected API destination");
 const response=await fetch(url,{headers:{Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error("Open5e HTTP "+response.status+" "+url.pathname);
 const raw=await response.text();if(Buffer.byteLength(raw)>20*1024*1024)throw Error("Page too large");
 return obj(JSON.parse(raw));
}
const cc=(v:unknown)=>JSON.stringify(v??"").toLowerCase().replace(/[^a-z0-9]/g,"");
export async function importPack(output:string){
 const entries:CompendiumEntry[]=[];
 for(const src of sources){
  const document=await request(new URL("/v2/documents/"+src.key+"/",origin));
  if(document.key!==src.key)throw Error("Document mismatch");
  const licenses=cc(document.licenses);
  if(!licenses.includes("ccby40")&&!licenses.includes("creativecommonsattribution40"))throw Error("CC BY 4.0 not confirmed for "+src.key+"; review license metadata");
  const attribution="Source: "+(str(document.name)||src.key)+"; Wizards of the Coast LLC, https://www.dndbeyond.com/srd. Structured data via Open5e (https://open5e.com/), CC BY 4.0 https://creativecommons.org/licenses/by/4.0/. Normalized into Loreforge content pack.";
  for(const [endpoint,kind] of Object.entries(endpoints)){
   const path="/v2/"+endpoint+"/";const url=new URL(path,origin);url.searchParams.set("document__key__in",src.key);url.searchParams.set("limit","100");
   let next:URL|null=url;const visited=new Set<string>();let count=0;
   while(next){
    if(next.origin!==origin||next.pathname!==path||next.searchParams.get("document__key__in")!==src.key||visited.has(next.href)||visited.size>=100)throw Error("Unexpected pagination");
    visited.add(next.href);const page=await request(next);if(!Array.isArray(page.results))throw Error("Missing results");
    for(const raw of page.results){
     const record=obj(raw);const doc=typeof record.document==="string"?record.document:obj(record.document).key;
     if(doc!==src.key)throw Error("Unapproved source "+String(doc));
     const key=str(record.key),name=str(record.name);if(!key||!name)throw Error("Missing content identity");
     entries.push({id:src.key+":"+endpoint+":"+key,kind,edition:src.edition,name,description:str(record.desc)||str(record.description),source:{document:str(document.name)||src.key,url:"https://www.dndbeyond.com/srd",license:"CC-BY-4.0",attribution},data:record});
     if(++count>10000)throw Error("Endpoint entry limit");
    }
    const n=page.next;next=typeof n==="string"&&n?new URL(n,origin):null;
    await new Promise(resolve=>setTimeout(resolve,120));
   }
   console.log(src.key,endpoint,count);
  }
 }
 const pack=compendiumPackSchema.parse({version:1,entries});
 if(new Set(entries.map(e=>e.id)).size!==entries.length)throw Error("Duplicate content identity");
 const path=resolve(output);await mkdir(dirname(path),{recursive:true});await writeFile(path+".tmp",JSON.stringify(pack),{mode:0o600});await rename(path+".tmp",path);
 console.log("Imported",entries.length,"entries to",path);
}
if(process.argv[1]?.endsWith("import-open5e.ts"))await importPack(process.argv[2]??"./data/compendium.json");
