import { mkdirSync } from "node:fs";
import { dirname,resolve,join } from "node:path";
import { makeApp } from "./app.js";
import {parsePlayers} from "./auth.js";
import {parseCampaigns} from "./campaigns.js";
import type {CampaignOptions} from "./campaigns.js";
import { SurrealStore } from "./surreal.js";
const dbPath=process.env.DB_PATH??"./data/loreforge.sqlite";
mkdirSync(dirname(dbPath),{recursive:true});
const graph=process.env.STORE==="surreal";
const surrealConfig={url:process.env.SURREAL_URL??"http://surreal:8000",username:process.env.SURREAL_USER??"",password:process.env.SURREAL_PASS??""};
const storage=graph?await SurrealStore.open(surrealConfig):undefined;
const campaigns:CampaignOptions[]=[];
for(const c of parseCampaigns(process.env.VTT_CAMPAIGNS_JSON)){
 const root=join(dirname(dbPath),"campaigns",c.id);mkdirSync(root,{recursive:true,mode:0o700});
 campaigns.push({...c,dbPath:join(root,"loreforge.sqlite"),playerDirectoryPath:join(root,"players.sqlite"),assetRoot:join(root,"assets"),storage:graph?await SurrealStore.open({...surrealConfig,database:"campaign_"+c.id}):undefined});
}
const {app}=await makeApp({dbPath,storage,campaigns,campaignName:process.env.VTT_CAMPAIGN_NAME,assetRoot:join(dirname(dbPath),"assets"),playerDirectoryPath:join(dirname(dbPath),"players.sqlite"),compendiumPath:process.env.COMPENDIUM_PATH??join(dirname(dbPath),"compendium.json"),origin:new URL(process.env.VTT_PUBLIC_URL??"http://localhost:5173").origin,secrets:{gm:process.env.GM_TOKEN??"",player:process.env.PLAYER_TOKEN??"",display:process.env.DISPLAY_TOKEN??"",mcp:process.env.LOREFORGE_MCP_TOKEN??"",players:parsePlayers(process.env.PLAYER_TOKENS_JSON)},...(process.env.WEB_ROOT?{webRoot:resolve(process.env.WEB_ROOT)}:{})});
await app.listen({host:"0.0.0.0",port:Number(process.env.PORT??3000)});
console.log("Loreforge listening");
for(const signal of ["SIGTERM","SIGINT"] as const)process.once(signal,()=>{void app.close().then(()=>process.exit(0),()=>process.exit(1))});
