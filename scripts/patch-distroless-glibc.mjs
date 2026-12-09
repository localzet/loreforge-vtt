import {cpSync,existsSync,lstatSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {dirname,join} from "node:path";

const minimum="2.41-12+deb13u6";
const packages=["libc6","libc-bin"];
const root="/patch-root";
mkdirSync(root,{recursive:true});
const paragraphs=value=>value.trim().split(/\n\s*\n/).filter(Boolean);
const field=(block,name)=>block.match(new RegExp("^"+name+": (.+)$","m"))?.[1];
const compare=(left,operator,right)=>{try{execFileSync("dpkg",["--compare-versions",left,operator,right],{stdio:"ignore"});return true}catch{return false}};
const base=paragraphs(readFileSync("/tmp/distroless-status","utf8"));
const updated=paragraphs(readFileSync("/var/lib/dpkg/status","utf8"));
const copied=[],versions=[];
for(const name of packages){
 const beforeIndex=base.findIndex(block=>field(block,"Package")===name);
 const after=updated.find(block=>field(block,"Package")===name);
 if(beforeIndex<0||!after)throw Error("Missing installed package metadata: "+name);
 const before=base[beforeIndex],oldVersion=field(before,"Version"),newVersion=field(after,"Version");
 if(!oldVersion||!newVersion||!/^Status: install ok installed$/m.test(before)||!/^Status: install ok installed$/m.test(after))throw Error("Invalid package status: "+name);
 if(!compare(newVersion,"ge",minimum))throw Error(name+" is not security-patched: "+newVersion+" < "+minimum);
 if(compare(oldVersion,"lt",minimum)){
  if(!compare(newVersion,"gt",oldVersion))throw Error("Patch source is not newer for "+name);
  const paths=execFileSync("dpkg-query",["-L",name],{encoding:"utf8"}).split(/\r?\n/).filter(Boolean);
  for(const path of paths){
   if(!path.startsWith("/")||path.startsWith("/var/lib/dpkg/")||path.startsWith("/usr/share/doc/")||path.startsWith("/usr/share/man/"))continue;
   let real;try{real=realpathSync(path)}catch{continue}
   if(!existsSync(real)||!lstatSync(real).isFile())continue;
   const destination=join(root,real.slice(1));mkdirSync(dirname(destination),{recursive:true});cpSync(real,destination,{preserveTimestamps:true});copied.push(real);
  }
  for(const suffix of [".list",".md5sums",".triggers",".conffiles"]){
   const source="/var/lib/dpkg/info/"+name+suffix;if(!existsSync(source))continue;
   const destination=join(root,source.slice(1));mkdirSync(dirname(destination),{recursive:true});cpSync(source,destination,{preserveTimestamps:true});
  }
  base[beforeIndex]=after;
 }
 versions.push({package:name,base:oldVersion,patched:field(base[beforeIndex],"Version")});
}
if(copied.length===0&&!versions.every(x=>compare(x.base,"ge",minimum)))throw Error("No patched glibc files were staged");
writeFileSync("/merged-status",base.join("\n\n")+"\n");
writeFileSync("/patch-manifest.json",JSON.stringify({source:"Debian trixie-security",minimum,packages:versions,files:[...new Set(copied)].sort()},null,2)+"\n");
process.stdout.write("Distroless glibc overlay: "+versions.map(x=>x.package+" "+x.base+" → "+x.patched).join("; ")+". Copied "+new Set(copied).size+" package files.\n");
