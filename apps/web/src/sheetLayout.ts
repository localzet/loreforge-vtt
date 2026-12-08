import type {CustomField} from "@loreforge/contracts";
/** First appearance determines section order; fields retain their relative order. */
export function sheetSections(fields:readonly CustomField[]){
 const sections=new Map<string,CustomField[]>();
 for(const field of fields){const name=field.section?.trim()??"",group=sections.get(name);
  if(group)group.push(field);else sections.set(name,[field]);
 }
 return [...sections].map(([name,fields])=>({name,fields}));
}
export function moveSheetField(fields:CustomField[],from:number,to:number){
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=fields.length||to>=fields.length||from===to)return fields;
 const next=[...fields],field=next.splice(from,1)[0]!;next.splice(to,0,field);return next;
}
