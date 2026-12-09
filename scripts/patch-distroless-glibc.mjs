import {cpSync,existsSync,lstatSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {dirname,join} from "node:path";

const minimum="2.41-12+deb13u6",name="libc6",root="/patch-root";
const field=(block,key)=>block.match(new RegExp("^"+key+": (.+)$","m"))?.[1];
const compare=(left,operator,right)=>{try{execFileSync("dpkg",["--compare-versions",left,operator,right],{stdio:"ignore"});return true}catch{return false}};
const base=readFileSync("/tmp/distroless-libc6","utf8"),status=readFileSync("/var/lib/dpkg/status","utf8");
const current=status.trim().split(/\n\s*\n/).find(block=>field(block,"Package")===name);
if(!current)throw Error("Patched Debian source has no installed libc6 package");
const oldVersion=field(base,"Version"),newVersion=field(current,"Version");
if(!oldVersion||!newVersion||!compare(newVersion,"ge",minimum))throw Error("Debian security source is not patched: "+newVersion);
mkdirSync(root,{recursive:true});
const copied=[],sums=[];
if(compare(oldVersion,"lt",minimum)){
 if(!compare(newVersion,"gt",oldVersion))throw Error("Patched libc6 package is not newer than the Distroless base");
 for(const path of execFileSync("dpkg-query",["-L",name],{encoding:"utf8"}).split(/\r?\n/).filter(Boolean)){
  if(!path.startsWith("/")||path.startsWith("/var/lib/dpkg/")||path.startsWith("/var/cache/")||path.startsWith("/var/log/"))continue;
  let real;try{if(!lstatSync(path).isFile())continue;real=realpathSync(path)}catch{continue}
  if(!existsSync(real)||!lstatSync(real).isFile())continue;
  const destination=join(root,real.slice(1));mkdirSync(dirname(destination),{recursive:true});cpSync(real,destination,{preserveTimestamps:true});copied.push(real);
  sums.push(createHash("md5").update(readFileSync(real)).digest("hex")+"  "+path.slice(1));
 }
 const drop=new Set(["Status","Config-Version","Conffiles","Triggers-Awaited","Triggers-Pending","Auto-Installed"]);
 let omitContinuation=false;
 const metadata=current.split(/\r?\n/).filter(line=>{
  if(/^[A-Za-z0-9-]+:/.test(line)){const key=line.slice(0,line.indexOf(":"));omitContinuation=drop.has(key);return !omitContinuation}
  return !omitContinuation;
 }).join("\n").trim()+"\n";
 const metaPath=join(root,"var/lib/dpkg/status.d/libc6"),sumsPath=join(root,"var/lib/dpkg/status.d/libc6.md5sums");
 mkdirSync(dirname(metaPath),{recursive:true});writeFileSync(metaPath,metadata);
 writeFileSync(sumsPath,sums.sort().join("\n")+"\n");
}
if(copied.length===0&&compare(oldVersion,"lt",minimum))throw Error("No patched libc6 package files were staged");
const manifest={source:"Debian trixie-security",minimum,package:name,base:oldVersion,patched:newVersion,files:[...new Set(copied)].sort()};
writeFileSync("/patch-manifest.json",JSON.stringify(manifest,null,2)+"\n");
process.stdout.write("Distroless libc6 overlay: "+oldVersion+" → "+newVersion+"; copied "+manifest.files.length+" package files.\n");
