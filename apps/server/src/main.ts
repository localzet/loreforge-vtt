import { mkdirSync } from "node:fs";
import { dirname,resolve } from "node:path";
import { makeApp } from "./app.js";
const dbPath=process.env.DB_PATH??"./data/loreforge.sqlite";
mkdirSync(dirname(dbPath),{recursive:true});
const {app}=await makeApp({dbPath,origin:new URL(process.env.VTT_PUBLIC_URL??"http://localhost:5173").origin,secrets:{gm:process.env.GM_TOKEN??"",player:process.env.PLAYER_TOKEN??"",display:process.env.DISPLAY_TOKEN??"",mcp:process.env.LOREFORGE_MCP_TOKEN??""},...(process.env.WEB_ROOT?{webRoot:resolve(process.env.WEB_ROOT)}:{})});
await app.listen({host:"0.0.0.0",port:Number(process.env.PORT??3000)});
console.log("Loreforge listening");
for(const signal of ["SIGTERM","SIGINT"] as const)process.once(signal,()=>{void app.close().then(()=>process.exit(0),()=>process.exit(1))});
