import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {makeApp} from "../src/app.js";
import {AccountDirectory} from "../src/accounts.js";
const a={gm:"a".repeat(32),player:"b".repeat(32),display:"c".repeat(32),mcp:"d".repeat(32),players:{alice:"i".repeat(32)}},b={gm:"e".repeat(32),player:"f".repeat(32),display:"g".repeat(32),mcp:"h".repeat(32)};
const factory=async(id:string,name:string)=>{const secret=()=>randomBytes(32).toString("hex");return {id,name,dbPath:":memory:",secrets:{gm:secret(),player:secret(),display:secret(),mcp:secret()}}};
test("accounts link memberships, create isolated campaigns, switch and revoke sessions",{timeout:30000},async()=>{
 const {app}=await makeApp({dbPath:":memory:",origin:"http://localhost",secrets:a,campaigns:[{id:"second",name:"Second",dbPath:":memory:",secrets:b}],campaignFactory:factory});
 const h=(token:string)=>({authorization:"Bearer "+token});
 const post=(path:string,token:string,payload:object)=>app.inject({method:"POST",url:"/api/v1/"+path,headers:h(token),payload});
 const info={username:"master",password:"long-unique-password"};
 const session=(token:string)=>app.inject({url:"/api/v1/session",headers:h(token)});
 try{
  assert.equal((await post("accounts/register",a.player,info)).statusCode,403);
  const r=await post("accounts/register",a.gm,info);assert.equal(r.statusCode,201);const account=r.json().token;
  assert.equal((await session(account)).statusCode,401);
  assert.equal((await post("accounts/login","",{...info,password:"wrong-password-123"})).statusCode,401);
  assert.equal((await post("accounts/link",account,{credential:b.gm})).statusCode,200);
  const select=async(campaignId:string)=>(await post("accounts/select",account,{campaignId})).json().token;
  const first=await select("main");assert.equal((await session(first)).json().campaign.id,"main");
  const second=await select("second");assert.equal((await session(first)).statusCode,401);assert.equal((await session(second)).json().campaign.id,"second");
  const made=await post("accounts/campaigns",account,{id:"third",name:"Third"});assert.equal(made.statusCode,201);
  const third=await select("third");assert.equal((await session(third)).json().campaign.id,"third");
  assert.equal((await post("accounts/logout",account,{})).statusCode,200);assert.equal((await session(third)).statusCode,401);
  const login=await post("accounts/login","",info);assert.equal(login.statusCode,200);assert.equal(login.json().memberships.length,3);
  const updated=await post("accounts/password",login.json().token,{current:info.password,next:"changed-unique-password"});assert.equal(updated.statusCode,200);
  assert.equal((await post("accounts/select",login.json().token,{campaignId:"main"})).statusCode,401);
 }finally{await app.close()}
});
test("managed identity revocation prevents account access",async()=>{
 const {app}=await makeApp({dbPath:":memory:",origin:"http://localhost",secrets:a});
 const post=(path:string,token:string,payload:object)=>app.inject({method:"POST",url:"/api/v1/"+path,headers:{authorization:"Bearer "+token},payload});
 try{
 const player=(await post("players",a.gm,{name:"bob"})).json();
 const r=await post("accounts/register",player.token,{username:"bob",password:"long-player-password"});assert.equal(r.statusCode,201);
 const account=r.json().token,selected=(await post("accounts/select",account,{campaignId:"main"})).json().token;
 assert.equal((await app.inject({url:"/api/v1/session",headers:{authorization:"Bearer "+selected}})).statusCode,200);
 assert.equal((await post("players/player%3Abob/revoke",a.gm,{})).statusCode,200);
 assert.equal((await app.inject({url:"/api/v1/session",headers:{authorization:"Bearer "+selected}})).statusCode,401);
 assert.equal((await post("accounts/select",account,{campaignId:"main"})).statusCode,403);
 }finally{await app.close()}
});
test("account registry and memberships persist without plaintext passwords",async()=>{
 const root=mkdtempSync(join(tmpdir(),"loreforge-accounts-")),path=join(root,"accounts.db");
 let d=new AccountDirectory(path);
 try{
 const r=await d.register("master","long-unique-password","main",{id:"gm",role:"gm"},()=>true),s=d.authenticate(r.token)!;
 d.registerCampaign(s,"third","Third");d.close();d=new AccountDirectory(path);
 assert.deepEqual(d.registeredCampaigns(),[{id:"third",name:"Third"}]);
 const login=await d.login("master","long-unique-password");assert.equal(d.memberships(d.authenticate(login.token)!.accountId).length,2);
 }finally{d.close();rmSync(root,{recursive:true,force:true})}
});
