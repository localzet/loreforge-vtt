import test from "node:test";
import assert from "node:assert/strict";
import {AssetUrlPool,type AssetUrlView} from "../src/assetUrlPool";
type Request={id:string;access:string;signal:AbortSignal;resolve:(blob:Blob)=>void;reject:(e:Error)=>void};
const tick=async()=>{await Promise.resolve();await Promise.resolve()};
function harness(){
 const requests:Request[]=[],revoked:string[]=[],views:AssetUrlView[]=[];let serial=0;
 const pool=new AssetUrlPool((id,access,signal)=>new Promise((resolve,reject)=>requests.push({id,access,signal,resolve,reject})),()=> "blob:"+ ++serial,url=>revoked.push(url),view=>views.push(view));
 return {pool,requests,revoked,views};
}
test("retains authorized URLs as fog expands and revokes removed assets",async()=>{
 const {pool,requests,revoked,views}=harness();
 pool.reconcile(["a"],"player");requests[0]!.resolve(new Blob());await tick();
 pool.reconcile(["a","b"],"player");assert.deepEqual(requests.map(r=>r.id),["a","b"]);assert.equal(views.at(-1)!.urls.a,"blob:1");
 requests[1]!.resolve(new Blob());await tick();pool.reconcile(["b"],"player");assert.deepEqual(revoked,["blob:1"]);assert.deepEqual(views.at(-1)!.urls,{b:"blob:2"});
 pool.dispose();assert.deepEqual(revoked,["blob:1","blob:2"]);
});
test("credential switches and removed pending assets cannot publish late results",async()=>{
 const {pool,requests,revoked,views}=harness();
 pool.reconcile(["a","b"],"old");requests[0]!.resolve(new Blob());await tick();
 pool.reconcile(["a","b"],"new");assert.equal(requests[1]!.signal.aborted,true);assert.deepEqual(revoked,["blob:1"]);assert.deepEqual(views.at(-1),{access:"new",urls:{}});
 requests[1]!.resolve(new Blob());await tick();assert.deepEqual(views.at(-1)!.urls,{});
 requests[2]!.resolve(new Blob());await tick();assert.equal(views.at(-1)!.urls.a,"blob:2");
 pool.reconcile(["a"],"new");assert.equal(requests[3]!.signal.aborted,true);requests[3]!.resolve(new Blob());await tick();assert.deepEqual(views.at(-1)!.urls,{a:"blob:2"});pool.dispose();
});
test("at most four pending requests; failure waits for next projection and disposal cancels",async()=>{
 const {pool,requests,views}=harness();pool.reconcile(["1","2","3","4","5","6"],"gm");assert.equal(requests.length,4);
 requests[0]!.reject(new Error("network"));await tick();assert.equal(requests.length,5);assert.equal(requests[4]!.id,"5");
 requests[1]!.resolve(new Blob());await tick();assert.equal(requests.length,6);assert.equal(requests[5]!.id,"6");
 pool.reconcile(["1","2","3","4","5","6"],"gm");assert.equal(requests.length,6);
 requests[2]!.resolve(new Blob());await tick();assert.equal(requests.length,7);assert.equal(requests[6]!.id,"1");
 const count=views.length;pool.dispose();for(const r of requests.slice(3)){assert.equal(r.signal.aborted,true);r.resolve(new Blob())}await tick();assert.equal(views.length,count);
});
