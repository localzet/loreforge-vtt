import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {io} from "socket.io-client";
import {makeApp} from "../src/app.js";
const secrets={gm:"g".repeat(32),player:"p".repeat(32),display:"d".repeat(32),mcp:"m".repeat(32)};
test("managed player persists, rotates, revokes active socket; GM-only",{timeout:20000},async()=>{
 const root=mkdtempSync(join(tmpdir(),"loreforge-players-"));const opts={dbPath:":memory:",playerDirectoryPath:join(root,"players.db"),origin:"http://localhost",secrets};
 let {app}=await makeApp(opts);
 const h=(token:string)=>({authorization:"Bearer "+token});
 try{
 const post=(path:string,data:object={},token=secrets.gm)=>app.inject({method:"POST",url:"/api/v1/players"+path,headers:h(token),payload:data});
 assert.equal((await post("",{name:"alex"},secrets.player)).statusCode,403);
 const result=await post("",{name:"alex"});assert.equal(result.statusCode,201);
 const {id,token}=result.json();assert.equal(id,"player:alex");
 assert.equal((await post("",{name:"alex"})).statusCode,409);
 await app.close();({app}=await makeApp(opts));
 const url=await app.listen({host:"127.0.0.1",port:0});
 assert.equal((await app.inject({url:"/api/v1/session",headers:h(token)})).statusCode,200);
 const listing=await app.inject({url:"/api/v1/players",headers:h(secrets.gm)});assert.ok(!listing.body.includes(token));assert.ok(listing.body.includes(id));
 const socket=io(url,{auth:{token},autoConnect:false,transports:["websocket"]});
 try{
 await new Promise<void>((resolve,reject)=>{socket.once("connect",resolve);socket.once("connect_error",reject);socket.connect()});
 const disconnected=new Promise<void>(resolve=>socket.once("disconnect",()=>resolve()));
 const rotate=await post("/"+encodeURIComponent(id)+"/rotate");assert.equal(rotate.statusCode,200);await disconnected;
 const replacement=rotate.json().token;assert.notEqual(replacement,token);
 assert.equal((await app.inject({url:"/api/v1/session",headers:h(token)})).statusCode,401);
 assert.equal((await app.inject({url:"/api/v1/session",headers:h(replacement)})).statusCode,200);
 assert.equal((await post("/"+encodeURIComponent(id)+"/revoke")).statusCode,200);
 assert.equal((await app.inject({url:"/api/v1/session",headers:h(replacement)})).statusCode,401);
 }finally{socket.disconnect()}
 }finally{await app.close();rmSync(root,{recursive:true,force:true})}
});
