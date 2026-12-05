import {existsSync,readFileSync} from "node:fs";
import {compendiumPackSchema} from "@loreforge/contracts";
import type {CompendiumEntry,ContentKind} from "@loreforge/contracts";
const source=(year:2014|2024)=>({document:year===2014?"SRD 5.1":"SRD 5.2.1",url:"https://www.dndbeyond.com/srd",license:"CC-BY-4.0" as const,attribution:"Includes material from the System Reference Document "+(year===2014?"5.1":"5.2.1")+" by Wizards of the Coast LLC, https://www.dndbeyond.com/srd, licensed CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Descriptions adapted and translated."});
const starter:CompendiumEntry[]=([2014,2024] as const).flatMap(year=>[
 {id:"starter:"+year+":fireball",kind:"spell",edition:year===2014?"dnd5e-2014":"dnd5e-2024",name:"Fireball",nameRu:"Огненный шар",description:"Огонь заполняет сферу радиусом 20 футов. Спасбросок Ловкости: 8d6 урона огнём или половина при успехе. За каждый уровень ячейки выше третьего добавляется 1d6.",source:source(year),data:{level:3,rangeFeet:150,radiusFeet:20,save:"dex",damage:"8d6",damageType:"fire",upcast:"1d6"}},
 {id:"starter:"+year+":bless",kind:"spell",edition:year===2014?"dnd5e-2014":"dnd5e-2024",name:"Bless",nameRu:"Благословение",description:"До трёх выбранных существ прибавляют 1d4 к броскам атаки и спасброскам, пока действует заклинание. Требуется концентрация.",source:source(year),data:{level:1,rangeFeet:30,concentration:true,bonus:"1d4"}},
 {id:"starter:"+year+":dagger",kind:"item",edition:year===2014?"dnd5e-2014":"dnd5e-2024",name:"Dagger",nameRu:"Кинжал",description:"Простое рукопашное оружие с колющим уроном 1d4; лёгкое, фехтовальное, метательное.",source:source(year),data:{damage:"1d4",damageType:"piercing",rangeFeet:[20,60]}}
]);
const normalize=(s:string)=>s.normalize("NFKC").toLowerCase().trim();
export class Compendium{
 readonly entries:CompendiumEntry[];
 constructor(path?:string){
  if(path&&existsSync(path)){
   const raw=readFileSync(path,"utf8");if(Buffer.byteLength(raw)>80*1024*1024)throw Error("Content pack exceeds 80 MiB");
   this.entries=compendiumPackSchema.parse(JSON.parse(raw)).entries;
  }else this.entries=starter;
  if(new Set(this.entries.map(e=>e.id)).size!==this.entries.length)throw Error("Duplicate compendium IDs");
 }
 search(opts:{query?:string;edition?:string;kind?:ContentKind;limit?:number}={}){
  const q=normalize(opts.query??"");
  return this.entries.filter(e=>(!opts.edition||e.edition===opts.edition)&&(!opts.kind||e.kind===opts.kind)&&(!q||normalize(e.name+" "+(e.nameRu??"")+" "+e.description).includes(q))).slice(0,Math.max(1,Math.min(50,opts.limit??20))).map(({data:_,description,...e})=>({...e,description:description.slice(0,600)}));
 }
 get(id:string){return this.entries.find(e=>e.id===id)}
}
