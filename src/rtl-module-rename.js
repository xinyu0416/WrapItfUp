/* A rename edits complete physical files. Parsed modules only carry the active
 * view of the file, so they must never be used to regenerate its contents. */
(function(root,factory){
 const api=factory(root);root.WIURtlModuleRename=api;
 if(typeof module==='object')module.exports=api;
})(globalThis,function(root){
'use strict';
const dep=(name,file)=>root[name]||(typeof require==='function'?require(file):null);
const sourceName=m=>m.sourceFilename||m.filename||m.name+'.v';
const compact=s=>String(s||'').replace(/\s/g,'');
const signature=m=>JSON.stringify([
 (m.parameters||[]).map(p=>[p.name,compact(p.type),compact(p.value),!!p.local]),
 m.ports.map(p=>[p.name,p.direction,compact(p.range),!!p.signed]).sort((a,b)=>a[0].localeCompare(b[0]))
]);
const fail=why=>{throw Error('模組改名未套用。'+why);};
function filenameFor(file,oldName,newName,physical){
 const parts=file.name.split('/'),base=parts.pop(),ext=/\.(sv|v)$/i.exec(base)?.[0];
 if(!ext||base!==oldName+ext)return file.name;
 const scan=physical(file.text);
 if(scan.ambiguous||scan.spans.length!==1)return file.name;
 return [...parts,newName+ext].join('/');
}
function filesOf(p){
 const files=new Map();
 for(const f of p.rtlSources){
  if(files.has(f.name))fail('專案有兩份 '+f.name+'，請先核對來源。');
  files.set(f.name,f);
 }
 // Older projects may store one complete source on each module instead.
 for(const m of p.modules){
  const file=sourceName(m),text=m.originalSource||m.source;
  if(!text||files.has(file))continue;
  const siblings=p.modules.filter(s=>sourceName(s)===file);
  const original=siblings.find(s=>s.originalSource)?.originalSource;
  if(!original&&siblings.length>1)fail('請先匯入共用檔 '+file+' 的完整 RTL。');
  files.set(file,{name:file,text:original||text});
 }
 return files;
}
function rememberFile(p,file,name,text,owner,newName){
 const edits=p.workbook.guiEditedSources||={};
 const original=Object.hasOwn(edits,file.name)?edits[file.name]:{baseText:file.text,module:owner};
 if(file.name!==name)delete edits[file.name];
 Object.defineProperty(edits,name,{value:original,writable:true,enumerable:true,configurable:true});
 // A change of type name cannot turn an explicit placeholder into real RTL.
 const proof=file.placeholderProvenance;
 if(proof?.text===file.text){
  proof.text=text;
  for(const entry of proof.modules||[])if(entry.name===owner)entry.name=newName;
 }
 if(!p.rtlSources.includes(file))p.rtlSources.push(file);
 file.name=name;file.text=text;
}
// Called only on a detached workbook. Throwing anywhere discards the candidate.
function syncSources(p,m,newName,physical){
 const P=dep('WIUParser','./assembly-parser'),R=dep('WIURtlRenameRefs','./rtl-rename-refs');
 const files=filesOf(p),oldName=m.name,oldFile=sourceName(m),target=files.get(oldFile);
 if(!target?.text)fail('找不到 '+oldName+' 的完整 RTL，請先匯入來源。');
 const newFile=filenameFor(target,oldName,newName,physical);
 const configs=[p.defineConfig,...(p.bundleConfig?.profiles||[]).map(x=>x.defineConfig)].filter(Boolean);
 const includes=configs.flatMap(c=>c.includes||[]);
 const filenames=new Set([...files.keys(),...includes.map(i=>i.name),...configs.map(c=>c.fileName).filter(Boolean)]);
 const targets=new Set([newFile.toLowerCase(),(newName+'.v').toLowerCase()]);
 if((newName+'.v').toLowerCase()===(p.top+'.v').toLowerCase())fail('新檔名與 Top 的 '+p.top+'.v 衝突，請換一個名稱。');
 for(const name of filenames)if(name!==oldFile&&targets.has(name.toLowerCase()))
  fail('新名稱與檔案 '+name+' 衝突，請換一個名稱。');
 const rewrite=(text,filename)=>R.rewrite(text,oldName,newName,{oldFile,newFile,filename,filenames});
 const dirty=new Set(),changedIncludes=new Set();
 for(const config of configs){
  for(const row of config.rows||[])if(row.value)rewrite('`define '+row.name+' '+row.value,'Defines '+row.name);
  for(const f of config.includes||[]){
   const result=rewrite(f.text,f.name);
   if(result.declarations)fail('引用檔 '+f.name+' 也宣告 '+oldName+'，請先拆分來源。');
   if(result.text!==f.text){changedIncludes.add(f.name);f.text=result.text;}
  }
 }
 for(const [filename,file] of files){
  const result=rewrite(file.text,filename);
  if(result.declarations!==(filename===oldFile?1:0))
   fail('無法在 '+oldFile+' 唯一定位 '+oldName+' 的宣告，請檢查 '+filename+' 與條件編譯。');
  if(file.text===result.text)continue;
  dirty.add(filename);
  rememberFile(p,file,filename===oldFile?newFile:filename,result.text,oldName,newName);
 }
 for(const key of ['prelude','advanced']){
  if(!p[key])continue;
  // Structured org endpoints come from instance IDs at export. An unresolved
  // raw directive is opaque and must not be silently left with a stale type.
  for(const line of p[key].split(/\r?\n/)){
   const match=/^\s*\/\/\s*realtek\s+(inst|conn|param)\s+(.+)$/.exec(line);
   if(!match)continue;
   const args=match[2].trim().split(/\s+/);
   if(match[1]==='conn')args.shift();
   if(args.some(token=>token.replace(/^(?:i|o|io):/,'').split('.')[0]===oldName))
    fail('進階 org 保留了 '+oldName+' 的 '+match[1]+' 指令，請先核對該行。');
  }
  const result=rewrite(p[key],key);
  if(result.declarations)fail('進階 org 也宣告了 '+oldName+'，請先核對。');
  p[key]=result.text;
 }
 for(const [filename,file] of files){
  if(!dirty.has(filename)&&!changedIncludes.size)continue;
  const active=p.modules.filter(s=>sourceName(s)===filename);
  const parsed=P.parseRtl(file.text,{filename:file.name,config:p.defineConfig});
  const error=parsed.issues.find(x=>x.severity==='error');
  if(error)fail(file.name+' 重新解析失敗。'+error.message);
  for(const s of active){
   const name=s===m?newName:s.name,view=parsed.modules.find(v=>v.name===name);
   if(!view||signature(view)!==signature(s))
    fail(file.name+' 的 '+name+' 與已存介面不一致，請先使用「更新 RTL」核對。');
   if(view.includeDependencies.some(n=>changedIncludes.has(n)))dirty.add(filename);
   // Retain the original ports, display groups, stable IDs and parameter records.
   s.source=view.source;s.filename=s.sourceFilename=file.name;s.preprocessKey=view.preprocessKey;
   s.issues=view.issues;s.includeDependencies=view.includeDependencies;
   if(Object.hasOwn(s,'originalSource'))s.originalSource=file.text;
  }
 }
 for(const row of p.companyConfig?.sources||[]){
  if(!row.path)continue;
  const linked=p.modules.find(s=>row.moduleId?row.moduleId===s.id:row.module===s.name);
  if(linked&&(linked===m||dirty.has(sourceName(linked))))row.renameReview=true;
 }
 for(const item of p.workbook.reusableModuleSources||[])if(item.file===oldFile)item.file=newFile;
}
return {syncSources};
});
