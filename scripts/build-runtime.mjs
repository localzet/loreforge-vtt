import {createRequire} from "node:module";
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from "node:fs";
import {join} from "node:path";
const require=createRequire(new URL("../apps/server/package.json",import.meta.url));
const ts=require("typescript");
// Full typechecking runs before this emission. Keep relative .js imports and
// workspace package boundaries identical to the source modules.
for(const root of ["apps/server","packages/contracts","packages/geometry"]){
 const compile=(src,dst)=>{
  mkdirSync(dst,{recursive:true});
  for(const entry of readdirSync(src,{withFileTypes:true})){
   const input=join(src,entry.name);
   if(entry.isDirectory()){compile(input,join(dst,entry.name));continue}
   if(!entry.name.endsWith(".ts")||entry.name.endsWith(".d.ts"))continue;
   const result=ts.transpileModule(readFileSync(input,"utf8"),{
    fileName:input,reportDiagnostics:true,
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,verbatimModuleSyntax:true,esModuleInterop:true}
   });
   const errors=(result.diagnostics??[]).filter(d=>d.category===ts.DiagnosticCategory.Error);
   if(errors.length)throw Error(errors.map(d=>ts.flattenDiagnosticMessageText(d.messageText,"\n")).join("\n"));
   writeFileSync(join(dst,entry.name.replace(/\.ts$/,".js")),result.outputText);
  }
 };
 compile(join(root,"src"),join(root,"dist"));
}
