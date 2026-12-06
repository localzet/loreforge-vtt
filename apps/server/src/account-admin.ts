import {dirname,join} from "node:path";
import {AccountDirectory} from "./accounts.js";
const username=process.argv[2]??"";
if(!/^[a-z0-9][a-z0-9_.-]{2,39}$/.test(username))throw Error("Usage: account-admin.ts <username>, password on stdin");
let input="";for await(const chunk of process.stdin){input+=String(chunk);if(input.length>256)throw Error("Password too long")}
const password=input.replace(/\r?\n$/,"");
const path=join(dirname(process.env.DB_PATH??"./data/loreforge.sqlite"),"accounts.sqlite");
const accounts=new AccountDirectory(path);
try{await accounts.operatorResetPassword(username,password);console.log("Password changed; all account sessions revoked.")}finally{accounts.close()}
