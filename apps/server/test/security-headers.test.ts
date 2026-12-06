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
