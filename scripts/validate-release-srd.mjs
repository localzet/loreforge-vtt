import {readFileSync,statSync} from "node:fs";
import {compendiumPackSchema} from "../packages/contracts/dist/index.js";
const path=process.argv[2];if(!path||statSync(path).size>80*1024*1024)throw Error("Missing or oversized SRD pack");
const p=compendiumPackSchema.parse(JSON.parse(readFileSync(path,"utf8")));
if(new Set(p.entries.map(e=>e.id)).size!==p.entries.length)throw Error("Duplicate SRD entry");
for(const e of ["dnd5e-2014","dnd5e-2024"]){
 const rows=p.entries.filter(x=>x.edition===e);
 for(const k of ["spell","creature","item","class","species"])if(!rows.some(x=>x.kind===k))throw Error("Missing "+e+"/"+k);
}
if(p.entries.some(e=>e.source.license!=="CC-BY-4.0"||!e.source.attribution.trim()))throw Error("Unapproved or unattributed source");
console.log("Validated licensed SRD entries:",p.entries.length);
