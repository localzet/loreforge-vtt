import { createHash,timingSafeEqual } from "node:crypto";
import type { Principal } from "@loreforge/contracts";
export type Secrets={gm:string;player:string;display:string;mcp:string};
export function validateSecrets(s:Secrets){
 const values=Object.values(s);
 if(values.some(v=>typeof v!=="string"||v.length<32)||new Set(values).size!==values.length)throw new Error("Four distinct secrets of at least 32 characters required");
 return s;
}
const digest=(s:string)=>createHash("sha256").update(s).digest();
export function matches(candidate:unknown,secret:string){return typeof candidate==="string"&&candidate.length<=1024&&timingSafeEqual(digest(candidate),digest(secret))}
export function authenticate(token:unknown,s:Secrets):Principal|null {
 for(const role of ["gm","player","display"] as const)if(matches(token,s[role]))return {id:role,role};
 return null;
}
export function bearer(header:unknown){return typeof header==="string"&&header.startsWith("Bearer ")?header.slice(7):null}
