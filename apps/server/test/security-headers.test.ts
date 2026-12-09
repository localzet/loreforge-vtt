import test from "node:test";
import assert from "node:assert/strict";
import {makeApp} from "../src/app.js";
const secrets={gm:"g".repeat(32),player:"p".repeat(32),display:"d".repeat(32),mcp:"m".repeat(32)};
test("security headers, foreign origins, bearer no-store and read-only display",async()=>{
 const {app}=await makeApp({dbPath:":memory:",secrets,origin:"https://vtt.example.test"});
 try{
 const good=await app.inject({url:"/api/v1/session",headers:{authorization:"Bearer "+secrets.player,origin:"https://vtt.example.test"}});
 assert.equal(good.statusCode,200);assert.equal(good.headers["cache-control"],"no-store");assert.match(String(good.headers["content-security-policy"]),/frame-ancestors 'none'/);assert.equal(good.headers["strict-transport-security"],"max-age=31536000");
 assert.equal(good.headers["cross-origin-resource-policy"],"same-origin");
 assert.equal((await app.inject({url:"/api/v1/session",headers:{authorization:"Bearer "+secrets.gm,origin:"https://foreign.example.test"}})).statusCode,403);
 assert.equal((await app.inject({method:"POST",url:"/api/v1/commands",headers:{authorization:"Bearer "+secrets.display},payload:{type:"chat.send",id:"00000000-0000-4000-8000-000000000022",text:"not permitted",private:false}})).statusCode,403);
 }finally{await app.close()}
});

test("static requests have a bounded separate quota from authenticated API commands and session reads",async()=>{
 const {mkdtempSync,writeFileSync,rmSync}=await import("node:fs"),{join}=await import("node:path"),{tmpdir}=await import("node:os");
 const root=mkdtempSync(join(tmpdir(),"lf-static-"));
 writeFileSync(join(root,"index.html"),"<html>Test</html>");
 writeFileSync(join(root,"app.js"),"void 0");
 const {app}=await makeApp({dbPath:":memory:",secrets,origin:"http://localhost",webRoot:root});
 try{
  for(let i=0;i<130;i++){const r=await app.inject({url:i%2?"/":"/app.js"});assert.equal(r.statusCode,200,r.body)}
  const headers={authorization:"Bearer "+secrets.player};
  for(let i=0;i<180;i++)assert.equal((await app.inject({url:"/api/v1/session",headers})).statusCode,200);
  assert.equal((await app.inject({url:"/api/v1/session",headers})).statusCode,429);
  assert.equal((await app.inject({url:"/app.js"})).statusCode,200);
  const image=await app.inject({url:"/api/v1/map-assets/00000000-0000-4000-8000-000000000022",headers});assert.equal(image.statusCode,404);
  assert.equal((await app.inject({url:"/api/v1/session"})).statusCode,401);
 }finally{await app.close();rmSync(root,{recursive:true,force:true})}
});
