// Read-only target-host checks. No token, response body or campaign data is printed.
import assert from "node:assert/strict";
import {checkMapAssets} from "./preflight-map.mjs";
const url=new URL(process.env.VTT_PREFLIGHT_URL??"https://vtt.localzet.com");
if(url.username||url.password||url.search||url.hash||url.pathname!=="/")throw Error("Use a bare origin without credentials");
const local=process.env.VTT_PREFLIGHT_LOCAL==="yes"&&url.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(url.hostname);
if(url.protocol!=="https:"&&!local)throw Error("HTTPS required (explicit loopback CI exception only)");
const gm=process.env.GM_TOKEN,player=process.env.PLAYER_TOKEN,display=process.env.DISPLAY_TOKEN,mcp=process.env.LOREFORGE_MCP_TOKEN;
if([gm,player,display,mcp].some(v=>typeof v!=="string"||v.length<32)||new Set([gm,player,display,mcp]).size!==4)throw Error("Four distinct credentials are required in the environment");
const expected=process.env.VTT_PREFLIGHT_CAMPAIGN??"main";
async function request(path,token,status=200,body,extra={}){
 const headers={...(token?{Authorization:"Bearer "+token}:{}),...(body?{"Content-Type":"application/json",Accept:"application/json, text/event-stream"}:{}),...extra};
 const r=await fetch(new URL(path,url),{headers,redirect:"error",signal:AbortSignal.timeout(15000),...(body?{method:"POST",body:JSON.stringify(body)}:{})});
 const route=path.startsWith("/api/v1/map-assets/")?"/api/v1/map-assets/:id":path;
 assert.equal(r.status,status,route+" unexpected HTTP status");
 if(path.startsWith("/api/")&&!extra.Origin)assert.match(r.headers.get("cache-control")??"",/no-store/i,"API cache policy");
 if(status!==200){await r.body?.cancel();return null}
 if(!local)assert.ok(Number((r.headers.get("strict-transport-security")??"").match(/max-age=(\d+)/i)?.[1])>=31536000||path==="/mcp","HSTS missing");
 return r;
}
async function view(token,role){
 const r=await request("/api/v1/session",token),data=await r.json();
 assert.ok(data.principal?.role===role,"Incorrect principal role");
 assert.ok(data.campaign?.id===expected,"Incorrect campaign");
 assert.ok(data.snapshot&&Array.isArray(data.snapshot.entities),"Invalid snapshot");
 return data;
}
function privacy(data){
 const s=data.snapshot,p=data.principal;
 assert.ok(s.entities.every(e=>e.visibility==="public"),"Secret entity projected");
 assert.ok(s.relations.every(e=>e.visibility==="public"),"Secret relation projected");
 assert.ok(s.tokens.every(t=>!t.hidden),"Hidden token projected");
 assert.ok(s.rolls.every(r=>!r.private||r.by===p.id),"Foreign private roll projected");
 assert.ok(s.chat.every(r=>!r.private||r.by===p.id),"Foreign private chat projected");
 assert.ok(s.characters.every(c=>p.role==="player"&&c.owner===p.id),"Foreign sheet projected");
 assert.ok([s.drafts,s.bundles,s.preparations].every(a=>Array.isArray(a)&&a.length===0),"Private proposals projected");
 assert.ok((s.rules??[]).length===0,"Private rule definitions projected");
 assert.ok((s.ruleRequests??[]).every(r=>p.role==="player"&&r.by===p.id&&s.characters.some(c=>c.id===r.actorId)),"Foreign rule requests projected");
 assert.ok((s.requestableRules??[]).every(r=>p.role==="player"&&Object.keys(r).every(k=>["id","revision","name","edition"].includes(k))),"Private rule details projected");
}
try{
 assert.equal((await (await request("/health")).json()).ok,true);
 const page=await request("/");
 assert.match(page.headers.get("content-type")??"",/text\/html/);
 assert.match(page.headers.get("content-security-policy")??"",/frame-ancestors 'none'/);
 assert.equal(page.headers.get("x-content-type-options"),"nosniff");
 await page.body?.cancel();
 console.log("PASS health, HTML, security headers and TLS policy");
 await request("/api/v1/session",undefined,401);
 await request("/api/v1/session",mcp,401);
 await request("/api/v1/session",gm,403,undefined,{Origin:"https://preflight-invalid.example"});
 const gmView=await view(gm,"gm"),playerView=await view(player,"player"),displayView=await view(display,"display");
 privacy(playerView);privacy(displayView);
 await request("/api/v1/players",player,403);
 await request("/api/v1/players",display,403);
 console.log("PASS role separation, campaign binding and snapshot privacy");
 const samples=await checkMapAssets(request,{token:gm,snapshot:gmView.snapshot},[{token:player,snapshot:playerView.snapshot},{token:display,snapshot:displayView.snapshot}]);
 console.log("PASS map asset projection and unknown-ID denial; catalog samples: "+samples.allowed+" allowed, "+samples.denied+" denied");
 if(!samples.allowed||!samples.denied)console.log("NOTE: empty sample class; repeat in disposable populated campaign for actual asset visibility evidence.");
 const rpc=(method,params={})=>({jsonrpc:"2.0",id:1,method,params});
 await request("/mcp",player,401,rpc("tools/list"));
 await request("/mcp",undefined,401,rpc("tools/list"));
 const tools=await (await request("/mcp",mcp,200,rpc("tools/list"))).json();
 assert.ok(tools.result?.tools?.some(t=>t.name==="campaign_summary"),"MCP tools unavailable");
 assert.ok(tools.result.tools.every(t=>!["draft.approve","preparation.approve"].includes(t.name)),"Unexpected approval tool");
 const summary=await (await request("/mcp",mcp,200,rpc("tools/call",{name:"campaign_summary",arguments:{}}))).json();
 assert.ok(!summary.result?.isError,"MCP campaign summary failed");
 const content=JSON.parse(summary.result.content.find(c=>c.type==="text").text);
 assert.ok(content.campaign?.id===expected,"MCP campaign mismatch");
 console.log("PASS MCP authentication, tool discovery and read-only campaign summary");
 console.log("Preflight passed. No game data changed; remote player and actual Codex acceptance remain separate.");
}catch(e){
 // Assertion messages are fixed or contain only route/status. Never dump errors,
 // bodies, headers or cause objects from remote responses.
 console.error("Preflight failed: "+(e?.code==="ERR_ASSERTION"?String(e.message).split("\n")[0]:"request or response validation failed"));
 process.exitCode=1;
}
