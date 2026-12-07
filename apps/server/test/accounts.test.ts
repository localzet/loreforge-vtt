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
  assert.equal(made.json().memberships.find((m:{campaignId:string})=>m.campaignId==="third").canRename,true);
  assert.equal((await post("accounts/campaigns/rename",account,{id:"main",name:"No"})).statusCode,403);
  assert.equal((await post("accounts/campaigns/rename",account,{id:"second",name:"No"})).statusCode,403);
  assert.equal((await post("accounts/campaigns/rename",third,{id:"third",name:"No"})).statusCode,401);
  assert.equal((await post("accounts/campaigns/rename",account,{id:"third",name:"   "})).statusCode,400);
  const player=await post("accounts/register",a.players.alice,{username:"alice",password:"long-player-password"});
  assert.equal(player.statusCode,201);
  assert.equal((await post("accounts/campaigns/rename",player.json().token,{id:"third",name:"No"})).statusCode,403);
  const renamed=await post("accounts/campaigns/rename",account,{id:"third",name:"  New title  "});
  assert.equal(renamed.statusCode,200);assert.equal(renamed.json().memberships.find((m:{campaignId:string})=>m.campaignId==="third").name,"New title");
  assert.equal((await session(third)).json().campaign.name,"New title");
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
 assert.equal((await post("players/player%3Abob/rotate",a.gm,{})).statusCode,200);
 assert.equal((await app.inject({url:"/api/v1/session",headers:{authorization:"Bearer "+selected}})).statusCode,401);
 }finally{await app.close()}
});
test("account registry and memberships persist without plaintext passwords",async()=>{
 const root=mkdtempSync(join(tmpdir(),"loreforge-accounts-")),path=join(root,"accounts.db");
 let d=new AccountDirectory(path);
 try{
 const r=await d.register("master","long-unique-password","main",{id:"gm",role:"gm"},()=>true),s=d.authenticate(r.token)!;
 d.registerCampaign(s,"third","Third");d.renameCampaign(s,"third","New title");d.close();d=new AccountDirectory(path);
 assert.deepEqual(d.registeredCampaigns(),[{id:"third",name:"New title"}]);
 const login=await d.login("master","long-unique-password");assert.equal(d.memberships(d.authenticate(login.token)!.accountId).length,2);
 await d.operatorResetPassword("master","operator-new-password");assert.equal(d.authenticate(login.token),null);await assert.rejects(()=>d.login("master","long-unique-password"),/Invalid credentials/);assert.ok((await d.login("master","operator-new-password")).token);
 }finally{d.close();rmSync(root,{recursive:true,force:true})}
});

test("managed display key is campaign-bound, read-only and revocable",async()=>{
 const {app}=await makeApp({dbPath:":memory:",origin:"http://localhost",secrets:a,campaigns:[{id:"second",name:"Second",dbPath:":memory:",secrets:b}]});
 const h=(token:string)=>({authorization:"Bearer "+token});
 try{
 const r=await app.inject({method:"POST",url:"/api/v1/display-keys",headers:h(b.gm),payload:{name:"TV",days:7}});assert.equal(r.statusCode,201);
 const {id,token}=r.json(),session=()=>app.inject({url:"/api/v1/session",headers:h(token)});
 assert.equal((await session()).json().principal.role,"display");assert.equal((await session()).json().campaign.id,"second");
 assert.equal((await app.inject({method:"POST",url:"/api/v1/commands",headers:h(token),payload:{type:"chat.send",id:"00000000-0000-4000-8000-000000000001",text:"No",private:false}})).statusCode,403);
 assert.equal((await app.inject({method:"DELETE",url:"/api/v1/display-keys/"+id,headers:h(a.gm)})).statusCode,404);
 assert.equal((await app.inject({method:"DELETE",url:"/api/v1/display-keys/"+id,headers:h(b.gm)})).statusCode,200);assert.equal((await session()).statusCode,401);
 }finally{await app.close()}
});

test("recovery code rotation, reset, revocation and no cross-account recovery",async()=>{
 const {app}=await makeApp({dbPath:":memory:",origin:"http://localhost",secrets:a});
 const post=(path:string,token:string,payload:object)=>app.inject({method:"POST",url:"/api/v1/accounts/"+path,headers:{authorization:"Bearer "+token},payload});
 const session=(token:string)=>app.inject({url:"/api/v1/session",headers:{authorization:"Bearer "+token}});
 try{
 const info={username:"master",password:"long-unique-password"};
 const account=(await post("register",a.gm,info)).json().token;
 const alice=(await post("register",a.players.alice,{username:"alice",password:"long-player-password"})).json().token;
 const selected=(await post("select",account,{campaignId:"main"})).json().token;
 assert.equal((await post("recovery-codes",selected,{password:info.password})).statusCode,401);
 const issued=await post("recovery-codes",account,{password:info.password});assert.equal(issued.statusCode,200);assert.match(issued.headers["cache-control"] as string,/no-store/);
 const codes=issued.json().codes as string[];assert.equal(new Set(codes).size,6);assert.ok(codes.every(c=>/^lfr_[0-9a-f]{64}$/.test(c)));
 const rotated=await post("recovery-codes",account,{password:info.password});assert.equal(rotated.statusCode,200);const fresh=rotated.json().codes as string[];
 const reset=(username:string,code:string)=>post("recover","",{username,code,next:"recovered-new-password"});
 assert.equal((await reset("master",codes[0]!)).statusCode,401);
 assert.equal((await reset("alice",fresh[0]!)).statusCode,401);
 assert.equal((await reset("master",fresh[0]!)).statusCode,200);
 assert.equal((await reset("master",fresh[1]!)).statusCode,401);
 assert.equal((await session(selected)).statusCode,401);
 assert.equal((await post("select",account,{campaignId:"main"})).statusCode,401);
 assert.equal((await post("select",alice,{campaignId:"main"})).statusCode,200);
 assert.equal((await post("login","",info)).statusCode,401);
 assert.equal((await post("login","",{...info,password:"recovered-new-password"})).statusCode,200);
 }finally{await app.close()}
});
test("recovery digests persist, concurrent attempts consume a single set and password changes revoke codes",async()=>{
 const root=mkdtempSync(join(tmpdir(),"lf-recovery-")),path=join(root,"accounts.db");
 let d=new AccountDirectory(path);
 try{
 const info={username:"master",password:"long-unique-password"};
 const issued=await d.register(info.username,info.password,"main",{id:"gm",role:"gm"},()=>true);
 const codes=await d.rotateRecoveryCodes(d.authenticate(issued.token)!,info.password);
 d.close();d=new AccountDirectory(path);
 const result=await Promise.allSettled([d.recoverPassword(info.username,codes[0]!,"new-password-first"),d.recoverPassword(info.username,codes[1]!,"new-password-second")]);
 assert.equal(result.filter(r=>r.status==="fulfilled").length,1);assert.equal(d.authenticate(issued.token),null);
 const pwd=result[0]!.status==="fulfilled"?"new-password-first":"new-password-second";
 const login=await d.login(info.username,pwd);
 const fresh=await d.rotateRecoveryCodes(d.authenticate(login.token)!,pwd);
 await d.operatorResetPassword(info.username,"operator-new-password");
 await assert.rejects(()=>d.recoverPassword(info.username,fresh[0]!,"cannot-recover-now"),/Invalid recovery credentials/);
 const active=await d.login(info.username,"operator-new-password");
 const more=await d.rotateRecoveryCodes(d.authenticate(active.token)!,"operator-new-password");
 await d.changePassword(d.authenticate(active.token)!,"operator-new-password","changed-again-password");
 await assert.rejects(()=>d.recoverPassword(info.username,more[0]!,"cannot-recover-now"),/Invalid recovery credentials/);
 }finally{d.close();rmSync(root,{recursive:true,force:true})}
});
