import {createHash,timingSafeEqual} from "node:crypto";
import type {Principal} from "@loreforge/contracts";
export type Secrets={gm:string;player:string;display:string;mcp:string;players?:Record<string,string>};
const validName=(s:string)=>/^[a-z0-9][a-z0-9_-]{0,39}$/.test(s);
export function parsePlayers(raw:string|undefined):Record<string,string>{
 if(!raw)return {};
 let parsed:unknown;try{parsed=JSON.parse(raw)}catch{throw Error("Invalid PLAYER_TOKENS_JSON")}
 if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw Error("PLAYER_TOKENS_JSON must be an object");
 const entries=Object.entries(parsed);
 if(entries.length>40||entries.some(([name,token])=>!validName(name)||typeof token!=="string"))throw Error("Invalid player configuration");
 return Object.fromEntries(entries) as Record<string,string>;
}
export function validateSecrets(s:Secrets){
 const entries=Object.entries(s.players??{});
 if(entries.length>40||entries.some(([name])=>!validName(name)))throw Error("Invalid player configuration");
 const values=[s.gm,s.player,s.display,s.mcp,...entries.map(([,v])=>v)];
 if(values.some(v=>typeof v!=="string"||v.length<32||v.length>1024)||new Set(values).size!==values.length)throw Error("Distinct access secrets of 32–1024 characters required");
 return s;
}
export function playerIds(s:Secrets){return ["player",...Object.keys(s.players??{}).map(name=>"player:"+name)]}
const digest=(s:string)=>createHash("sha256").update(s).digest();
export function matches(candidate:unknown,secret:string){return typeof candidate==="string"&&candidate.length<=1024&&timingSafeEqual(digest(candidate),digest(secret))}
export function authenticate(token:unknown,s:Secrets):Principal|null {
 for(const role of ["gm","player","display"] as const)if(matches(token,s[role]))return {id:role,role};
 for(const [name,secret] of Object.entries(s.players??{}))if(matches(token,secret))return {id:"player:"+name,role:"player"};
 return null;
}
export function bearer(header:unknown){return typeof header==="string"&&header.startsWith("Bearer ")?header.slice(7):null}
