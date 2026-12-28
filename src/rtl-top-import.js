/* Structural RTL intake. Operate on a private candidate and fail closed when a
   statement cannot be represented. Original text stays in the workbook archive.
   No behavioural elaboration, source rewriting on disk or behavioural synthesis. */
(function(root){
'use strict';
const dep=(key,file)=>root[key]||(typeof require==='function'?require('./'+file):null);
const P=dep('WIUParser','assembly-parser'),C=dep('WIUCore','assembly-core'),W=dep('WIUWorkbook','workbook');
const clone=x=>JSON.parse(JSON.stringify(x));
const ident=/^[A-Za-z_][A-Za-z0-9_$]*/;
const compact=s=>s.trim().replace(/\s+/g,' ');
function fail(s){throw Error(s);}
function takeParen(s){
  if(!s.startsWith('('))fail('需要完整的括號');
  let depth=0;
  for(let i=0;i<s.length;i++){
    if(s[i]==='(')depth++;
    if(s[i]===')'&&!--depth)return [s.slice(1,i),s.slice(i+1).trim()];
  }
  fail('括號未配對');
}
function named(s,kind){
 const rows=[],seen=new Set();
 if(!s.trim())return rows;
 for(const part of P.splitTop(s,',')){
   const m=/^\s*\.\s*([A-Za-z_][A-Za-z0-9_$]*)\s*(\([\s\S]*)$/.exec(part);
   if(!m)fail(kind+' 具名連接應寫為 .name(value)，無法辨識 '+part.trim().slice(0,65));
   if(seen.has(m[1]))fail(kind+' 重複連接 '+m[1]);
   const [expr,extra]=takeParen(m[2]);
   if(extra)fail('連接後仍有無法辨識的內容 '+extra.slice(0,65));
   seen.add(m[1]);rows.push([m[1],compact(expr)]);
 }
 return rows;
}
function bindings(raw,ordered,kind,loose=false){
 if(!raw.trim())return [];
 const parts=P.splitTop(raw,',');
 if(parts.every(s=>/^\s*\./.test(s)))return named(raw,kind);
 if(parts.some(s=>/^\s*\./.test(s)))fail(kind+' 不可混用具名與位置式連接');
 if(!loose&&parts.length>ordered.length)fail(kind+' 位置超過宣告數量 '+ordered.length);
 return parts.map((part,i)=>[ordered[i]?.name||'port_'+(i+1),compact(part)]);
}
// IEEE 1800 §6.10. Only identifiers in instance port expressions and
// continuous-assignment lvalues can implicitly declare scalar nets here.
// Neither a parameter nor a select index nor an assign RHS creates a wire.
function signalNames(expr){
 if(!expr)return [];
 const found=new Set(),nodes=[C.parseExpression(expr)];
 while(nodes.length){
   const n=nodes.pop();
   if(n.kind==='ref'||n.kind==='select')found.add(n.name);
   else if(n.parts)nodes.push(...n.parts);
   else if(n.kind==='unary')nodes.push(n.value);
   else if(n.kind==='binary')nodes.push(n.left,n.right);
   else if(n.kind==='ternary')nodes.push(n.test,n.yes,n.no);
 }
 return [...found];
}
function defaultType(prefix,type='wire'){
 for(const m of prefix.matchAll(/^\s*\x60(default_nettype|resetall)\b[ \t]*(\w*)/gm))type=m[1]==='resetall'?'wire':m[2];
 return type;
}
function implicitNets(p,used,net,type,warn=null){
 const params=new Set(p.parameters.map(x=>x.name));
 for(const expr of p.connections.map(c=>c.expr).concat(p.assigns.map(a=>a.target))){
   let names;
   try{names=signalNames(expr)}catch(e){
     if(!warn)throw e;
     warn(expr,'運算式無法完整解析',expr);continue;
   }
   for(const key of names){
     if(used.has(key)||params.has(key))continue;
     if(type!=='wire'){
       const msg='未宣告 '+key+'，default_nettype '+type+' 下無法建立隱含 wire，請明確宣告';
       if(!warn)fail(msg);
       warn(key,msg,expr);
     }
     net(key,'wire','',false);
     const added=p.nets.at(-1);
     added.implicit=true;
     if(type!=='wire')added.unknownWidth=true;
   }
 }
}
function topBody(m){
 const clean=P.stripComments(m.source||'').trim(),head=clean.indexOf(';');
 if(head<0||!/\bendmodule\s*$/.test(clean))fail('缺少完整 module 來源');
 return clean.slice(head+1).replace(/\bendmodule\s*$/,'');
}
const skip=/^(?:assign|localparam|parameter|input|output|inout|wire|reg|logic|integer|always\w*|initial|function|task)\b/;
function analyze(plan,existing){
 if(plan.org||!plan.modules?.length)return [];
 const referenced=new Set(),candidates=[];
 for(const m of plan.modules){
   let body;
   try{body=topBody(m)}catch{continue}
   const parts=P.splitTop(body,';').map(compact);
   let instance=false;
   for(const s of parts){
     if(skip.test(s))continue;
     const match=/^([A-Za-z_][A-Za-z0-9_$]*)\s*(?:#\s*\(|\s+[A-Za-z_][A-Za-z0-9_$]*\s*\()/.exec(s);
     if(match){instance=true;referenced.add(match[1]);}
   }
   if(instance||/(?:\bend(?:generate|case)?\b|\x60endif)\s+[A-Za-z_][\w$]*\s+(?:#\s*\(|[A-Za-z_][\w$]*\s*\()/.test(body))candidates.push(m.name);
 }
 return candidates.map(name=>({name,root:!referenced.has(name)})).sort((a,b)=>Number(b.root)-Number(a.root));
}
// The user may already have definitions. Never overwrite existing assembly
// or offer to silently flatten an editable hierarchical design.
function available(p){
 return !p.hierarchy&&!p.originalOrg&&!p.instances?.length&&!p.connections?.length&&!p.assigns?.length&&!p.nets?.length&&!Object.keys(p.parameters||{}).length;
}
function restore(plan,name){
 const source=plan.project;
 if(!available(source))fail('目前已有 Top 設計. 請先另存專案並建立空白專案, 再開啟既有 Top.');
 const m=plan.modules.find(x=>x.name===name);
 if(!m||plan.org)fail('找不到指定的 Top 定義');
 if(plan.partialOnly)fail('部分宣告無法安全還原，請使用「只畫圖（唯讀）」查看。');
 const f=(source.rtlSources||[]).find(x=>x.name===m.sourceFilename);
 if(!f)fail('找不到原始 Top 來源');
 // The preprocessor converts CRLF to LF. Match in normalized text and map
 // both boundaries back to the original before removing just this module.
 const original=P.stripComments(f.text.replace(/\r\n/g,'\n'));
 const clean=P.stripComments(m.source.replace(/\r\n/g,'\n')).trim();
 function offset(index){
   if(original.length===f.text.length)return index;
   let end=index;
   for(let i=0;i<end;i++)if(f.text[i]==='\r'&&f.text[i+1]==='\n')end++;
   return end;
 }
 const head=clean.slice(0,clean.indexOf(';'));
 if(/["\\\x60]/.test(clean)||/\x60(?:ifdef|ifndef|else|elsif|endif|include|define|undef)\b/.test(original))fail('Top 含巨集、字串或跳脫識別字, 請先展開或改用子模組模式.');
 if(/\b(?:tri\w*|wand|wor|uwire|var|bit|reg)\b/.test(head))fail('Top 接腳型別無法安全轉為 wire.');
 if(m.parameters.some(t=>t.type&&t.type!=='integer'))fail('Top 參數目前只支援無型別或 integer, 以免改變 signed 或位寬.');
 const start=original.indexOf(clean);
 if(start<0||original.indexOf(clean,start+1)>=0)fail('預處理後的 Top 無法對應到唯一原始區段, 請先展開 RTL.');
 if(/^\s*:/.test(original.slice(start+clean.length))||/\*\)\s*$/.test(original.slice(0,start)))fail('Top 含額外 attribute 或 endmodule 標記, 不會略過.');
 const p=clone(source);
 p.top=m.name;p.parameters=clone(m.parameters);p.orgEdited=true;
 p.modules=p.modules.filter(t=>t.name!==name);
 const definitions=new Map(p.modules.map(x=>[x.name,x]));
 const used=new Set();
 const net=(name,direction,range,signed,comment='')=>{
   if(used.has(name))fail('重複宣告 '+name);
   used.add(name);p.nets.push({id:'rtl_n'+p.nets.length,name,direction,range:compact(range||''),signed:!!signed,comment});
 };
 for(const port of m.ports)net(port.name,port.direction,port.range,port.signed,port.comment);
 const ansi=/\b(?:input|output|inout)\b/.test(head);
 const body=topBody(m);
 const unsupported=/\b(generate|endgenerate|always\w*|initial|function|task|for|case)\b/.exec(body);
 if(unsupported)fail(name+' 包含 '+unsupported[1]+'，不支援 generate、條件例化或行為邏輯');
 const pieces=P.splitTop(body,';');
 if(pieces.pop().trim())fail('Top 末尾有未結束的敘述');
 const addAssign=(target,expr)=>p.assigns.push({id:'rtl_a'+p.assigns.length,target:compact(target),expr:compact(expr)});
 for(const [index,part] of pieces.entries()){
   const s=compact(part);if(!s)continue;
   try{
     if(/^(?:input|output|inout)\b/.test(s)){
       if(ansi||/\b(?:reg|tri\w*|wand|wor|uwire|var|bit)\b/.test(s))fail('不支援重複或特殊型別的 Top 接腳宣告');
       continue; // Verilog-95 ports were validated by assembly-parser.
     }
     if(/^(?:localparam|parameter)\b/.test(s)){
       for(const decl of P.splitTop(s,',')){
         const d=/^(?:(?:parameter|localparam)\s+)?(?:integer\s+)?([A-Za-z_][A-Za-z0-9_$]*)\s*=\s*(.+)$/.exec(decl.trim());
         if(!d||!m.parameters.some(t=>t.name===d[1]&&compact(t.value)===compact(d[2])))fail('不支援的 Top 參數 '+decl);
       }
       continue;
     }
     const def=/^(wire|logic)\s+(?:(signed|unsigned)\s+)?(\[[^\]]+\])?\s*(.+)$/.exec(s);
     if(def){
       for(const item of P.splitTop(def[4],',')){
         const decl=/^([A-Za-z_][A-Za-z0-9_$]*)\s*(?:=\s*(.+))?$/.exec(item.trim());
         if(!decl||def[1]==='logic'&&decl[2])fail('不支援的宣告或變數初值 '+item);
         net(decl[1],'wire',def[3],def[2]==='signed');
         if(decl[2])addAssign(decl[1],decl[2]);
       }
       continue;
     }
     if(/^assign\b/.test(s)){
       for(const part of P.splitTop(s.slice(6),',')){
         const eq=part.indexOf('=');
         if(eq<1||!part.slice(eq+1).trim())fail('不完整的 assign');
         addAssign(part.slice(0,eq),part.slice(eq+1));
       }
       continue;
     }
     if(/^(?:generate|endgenerate|if|for|case|always\w*|initial|function|task|begin|end)\b/.test(s))fail('不支援 generate、條件例化或行為邏輯');
     const child=ident.exec(s)?.[0],module=definitions.get(child);
     if(!module)fail('無法解析 '+(child||s.slice(0,30))+', 請提供子模組或確認語法');
     let rest=s.slice(child.length).trim(),overrides=[];
     if(rest[0]==='#'){
       const [raw,tail]=takeParen(rest.slice(1).trim());rest=tail;
       overrides=bindings(raw,module.parameters.filter(t=>!t.local),'參數');
       for(const [key,value] of overrides)if(!value||!module.parameters.some(t=>t.name===key&&!t.local))fail('未知或空白參數 '+key);
     }
     const instName=ident.exec(rest)?.[0];if(!instName)fail('缺少實例名稱');
     const [portsText,tail]=takeParen(rest.slice(instName.length).trim());
     if(tail)fail('每個敘述只支援一個實例');
     const id='rtl_i'+p.instances.length;
     p.instances.push({name:instName,module:child,id,parameters:Object.fromEntries(overrides)});
     const ports=new Set(module.ports.map(t=>t.name));
     for(const [port,expr] of bindings(portsText,module.ports,'接腳')){
       if(!ports.delete(port))fail(child+' 沒有接腳 '+port);
       p.connections.push({id:'rtl_c'+p.connections.length,instance:id,port,expr});
     }
     if(ports.size)fail(instName+' 遺漏接腳 '+[...ports].slice(0,5).join(', ')+'，刻意留空請使用 .port()');
   }catch(e){fail(name+' 第 '+(index+1)+' 段「'+s.slice(0,58)+'」 '+e.message);}
 }
 if(!p.instances.length)fail('沒有可組裝的實例');
 implicitNets(p,used,net,defaultType(original.slice(0,start)));
 // Avoid shipping both the original Top and the generated Top. Retain other
 // declarations from the same file, with the exact original saved separately.
 const originalFile=p.rtlSources.find(x=>x.name===f.name);
 const siblings=p.modules.filter(x=>x.sourceFilename===f.name);
 const remaining=f.text.slice(0,offset(start))+(f.text.includes('\r\n')?'\r\n':'\n')+f.text.slice(offset(start+clean.length));
 const retained=P.stripComments(remaining).trim().length>0;
 let path=f.name;
 if(retained&&path.toLowerCase()===(name+'.v').toLowerCase()){
   let n=0;do{path=name+'_children'+(n||'')+'.v';n++;}while(p.rtlSources.some(x=>x.name.toLowerCase()===path.toLowerCase()));
 }
 p.archivedRtlSources=p.archivedRtlSources||[];
 p.archivedRtlSources.push({...originalFile,reason:'既有 Top 已轉為可編輯組裝, 完整原文保留供核對.',modules:[name,...siblings.map(x=>x.name)],replacedBy:retained?[path]:[]});
 if(retained){
   originalFile.name=path;originalFile.text=remaining;
   for(const sibling of siblings){sibling.sourceFilename=path;sibling.filename=path;}
 }else p.rtlSources=p.rtlSources.filter(x=>x!==originalFile);
 const next=W.normalize(p);
 const errors=C.validate(next).filter(x=>x.severity==='error');
 if(errors.length)fail('結構核對未通過 ('+errors.length+') '+errors.slice(0,4).map(x=>x.message).join(' / '));
 return next;
}
// The normal intake stays strict. If a physical declaration failed, offer
// the complete source as a view, and import only independently valid siblings.
// Never replace an existing source file by a salvaged fragment.
function previewIntake(project,rows,options={}){
 const I=dep('WIUImportReview','import-review-r118');
 if(options.targetModule||rows.some(r=>r.role==='org')||!rows.some(r=>r.role==='rtl'))return I.intake(project,rows,options);
 let plan,failed=null;
 try{plan=I.intake(project,rows,options);}
 catch(e){if(!e.issues||e.issues.some(x=>x.code==='DUPLICATE_MODULE'))throw e;failed=e;}
 const modules=[],seen=new Set(),skipped=[],safe=[],backups=[];
 let mergeable=true;
 for(const f of rows){
   if(f.role!=='rtl'){safe.push(f);continue;}
   const blocks=P.physicalModules(f.text);
   let body='',start=0,removed=false,kept=0,type='wire';
   for(const span of blocks){
     if(seen.has(span.name)){
       // Alternate preprocessor branches must not be combined.
       if(plan)return plan;
       throw failed;
     }
     seen.add(span.name);
     const m=P.diagramModule(span);
     m.sourceFilename=f.name;
     const gap=f.text.slice(start,span.start);start=span.end;
     m.netType=type=defaultType(P.stripComments(gap),type);
     modules.push(m);
     if(!failed)continue;
     body+=gap;
     const r=P.parseRtl(span.source,{config:project.defineConfig,filename:f.name});
     if(span.complete&&r.modules.length===1&&!r.issues.some(i=>i.severity==='error')){
       body+=span.source;kept++;
     }else{
       body+=span.source.replace(/[^\r\n]/g,' ');
       removed=true;skipped.push(m.name);
     }
   }
   if(!failed)continue;
   if(removed||!blocks.length){
     if((project.rtlSources||[]).some(x=>x.name===f.name))mergeable=false;
     backups.push({name:f.name,text:f.text,reason:'部分宣告未匯入，保留原始檔供核對。',modules:blocks.map(m=>m.name),replacedBy:kept?[f.name]:[]});
   }
   if(kept)safe.push({...f,text:body+f.text.slice(start)});
 }
 if(failed){
   if(!modules.length)throw failed;
   if(mergeable&&skipped.length&&safe.some(f=>f.role==='rtl')){
     try{plan=I.intake(project,safe,options);}catch{plan=null;}
   }
   if(!plan){
     plan={project:clone(project),modules:[],org:false,issues:[],impact:{changed:[],kept:0,affectedInstances:[]}};
   }else{
     plan.project.archivedRtlSources=[...(plan.project.archivedRtlSources||[]),...backups];
   }
   plan.partialOnly=true;
   plan.materials=rows.map(f=>({name:f.name,role:f.role,bytes:new TextEncoder().encode(f.text).length}));
   plan.skippedModules=skipped;
   plan.partialError=failed.message;
 }
 plan.diagramModules=modules;
 return plan;
}
function diagramCandidates(plan){
 if(plan.org)return [];
 const list=analyze(plan),hits=new Map(list.map(x=>[x.name,x]));
 const modules=plan.diagramModules||plan.modules;
 const referenced=new Set(),structural=new Set();
 for(const m of modules){
   const body=m.diagramBody||'';
   const names=body.matchAll(/\b([A-Za-z_][\w$]*)\s*(?:#\s*\(|\s+([A-Za-z_][\w$]*)\s*\()/g);
   let hasChildren=false;
   for(const hit of names){
     if(skip.test(hit[1])||/^(?:begin|end|if|for|else|posedge|negedge|generate|endgenerate)$/.test(hit[1]))continue;
     referenced.add(hit[1]);hasChildren=true;
   }
   if(hasChildren)structural.add(m.name);
   if(hasChildren||/\b(?:always\w*|generate|initial)\b|\x60ifn?def\b/.test(body)||plan.partialOnly){
     hits.set(m.name,{name:m.name,root:true});
   }
 }
 if(!hits.size)for(const m of modules)hits.set(m.name,{name:m.name,root:true});
 return [...hits.values()].map(t=>({...t,root:t.root&&!referenced.has(t.name),hasChildren:structural.has(t.name)}))
    .sort((a,b)=>Number(b.hasChildren)-Number(a.hasChildren)||Number(b.root)-Number(a.root));
}
// Skip a whole nonstructural block, including nested begin/end or the
// full generate region. Do not present conditional instances as unconditional.
function structuralStatements(raw,warn){
 let source=raw.replace(/"(?:\\.|[^"\\])*"/g,x=>x.replace(/./g,'?'));
 const directives=/\x60(?:ifdef|ifndef|endif)\b/g;
 let d,n=0,begin=0,masked=[];
 while((d=directives.exec(source))){
   if(d[0]==='\x60endif'){
     if(n&&!--n)masked.push([begin,d.index+d[0].length]);
   }else if(n++===0)begin=d.index;
 }
 if(n)masked.push([begin,source.length]);
 if(masked.length){
   let cur=0,out='';
   for(const [a,b] of masked){
     warn('ifdef','條件編譯區塊，未解析',raw.slice(a,b));
     out+=source.slice(cur,a)+source.slice(a,b).replace(/[^\n]/g,' ');
     cur=b;
   }
   source=out+source.slice(cur);
 }
 source=source.replace(/^[ \t]*\x60[^\n]*/gm,s=>{
   warn(s.trim().split(/\s/)[0],'前處理指令，未解析',s);return ' '.repeat(s.length);
 });
 const result=[];
 let start=0;
 const token=/\b(?:generate|endgenerate|initial|always\w*|final|task|function|endtask|endfunction|begin|end|casex?|casez|endcase|if|for|else)\b|[();]/g;
 const block={begin:'end',generate:'endgenerate',function:'endfunction',task:'endtask',case:'endcase',casex:'endcase',casez:'endcase'};
 let hit;
 while((hit=token.exec(source))){
   const word=hit[0];
   if(word===';'){const s=source.slice(start,hit.index).trim();if(s)result.push(s);start=token.lastIndex;continue;}
   if(word==='('||word===')')continue;
   if(source.slice(start,hit.index).trim())continue;
   const stack=[];
   if(block[word])stack.push(block[word]);
   let parens=0,part;
   while((part=token.exec(source))){
     const key=part[0];
     if(key==='('){parens++;continue;}
     if(key===')'){parens--;continue;}
     if(parens)continue;
     if(block[key])stack.push(block[key]);
     else if(stack.length&&stack.at(-1)===key)stack.pop();
     else if(key!==';')continue;
     if(!stack.length){
       // A single-statement always may still have an else clause. Consume
       // the complete chain, otherwise the last write/read is lost.
       if(/^always\w*$/.test(word)&&/^\s*(?::\s*[A-Za-z_][\w$]*\s*)?else\b/.test(source.slice(token.lastIndex)))continue;
       break;
     }
   }
   let end=part?token.lastIndex:source.length;
   if(part?.[0]==='end'){
     const label=/^\s*:\s*[A-Za-z_][\w$]*/.exec(source.slice(end));
     if(label)end+=label[0].length;
   }
   warn(word,word+' 區塊，未解析',raw.slice(hit.index,end));
   start=token.lastIndex=end;
 }
 const rest=source.slice(start).trim();
 if(rest)warn('Top','未完整結束的敘述',rest);
 return result;
}
function diagram(plan,name){
 const available=plan.diagramModules||plan.modules;
 const top=available.find(x=>x.name===name);
 if(plan.org||!top)fail('找不到要繪製的 Top');
 const p=C.newProject();
 p.top=name;p.parameters=clone(top.parameters||[]);
 p.workbook=W.normalize(C.newProject()).workbook;
 const issues=[],used=new Set(),definitions=new Map(),loaded=new Map();
 p.readOnlyDiagram={issues};
 const warn=(name,reason,raw='')=>{issues.push({name,reason,raw:String(raw).trim()});};
 for(const m of [...(plan.project?.modules||[]),...available])definitions.set(m.name,m);
 const errors=(top.issues||[]).filter(i=>i.code!=='PREPROCESSOR_UNRESOLVED'||!/^\s*\x60/m.test(top.diagramBody||''));
 if(errors.length)warn(name,'Top 部分宣告無法解析',errors.map(i=>i.message).join('\n'));
 const net=(name,direction,range,signed,extra={})=>{
   if(used.has(name)){warn(name,'名稱重複，請檢查宣告');return;}
   used.add(name);p.nets.push({...extra,id:'view_n'+p.nets.length,name,direction,range:compact(range||''),signed:!!signed});
 };
 for(const port of top.ports){
   net(port.name,port.direction,port.range,port.signed,port);
   if(port.unknownWidth)warn('Top.'+port.name,'位寬未知',port.rawDeclaration);
 }
 const assign=(lhs,rhs)=>p.assigns.push({id:'view_a'+p.assigns.length,target:compact(lhs),expr:compact(rhs)});
 const seenInst=new Set(),body=top.diagramBody??topBody(top);
 for(const raw of structuralStatements(body,warn)){
   const s=compact(raw);
   try{
     if(/^(input|output|inout|parameter|localparam|genvar)\b/.test(s))continue;
     const decl=/^(wire|logic|reg|tri|bit)\s+(?:(signed|unsigned)\s+)?(\[[^\]]+\])?\s*(.+)$/.exec(s);
     if(decl){
       for(const item of P.splitTop(decl[4],',')){
         const m=/^([A-Za-z_][A-Za-z0-9_$]*)\s*(?:=\s*(.+))?$/.exec(item.trim());
         if(!m){warn(decl[1],'訊號宣告，未解析',item);continue;}
         if(!used.has(m[1]))net(m[1],'wire',decl[3],decl[2]==='signed');
         if(m[2]){
           if(decl[1]==='wire')assign(m[1],m[2]);else warn(m[1],'初始值，未解析',item);
         }
       }
       continue;
     }
     if(/^assign\b/.test(s)){
       for(const item of P.splitTop(s.slice(6),',')){
         const eq=item.indexOf('=');
         if(eq<1||!item.slice(eq+1).trim()){warn('assign','指派未解析',item);continue;}
         const rhs=item.slice(eq+1);
         try{C.parseExpression(rhs);}catch{warn(item.slice(0,eq).trim(),'運算式未解析',item);}
         assign(item.slice(0,eq),rhs);
       }
       continue;
     }
     const child=ident.exec(s)?.[0];
     if(!child||!C.validName(child))fail('未解析的敘述');
     let rest=s.slice(child.length).trim(),overrides=[];
     const known=definitions.get(child);
     if(rest[0]==='#'){
       const [raw,tail]=takeParen(rest.slice(1).trim());rest=tail;
       try{overrides=bindings(raw,(known?.parameters||[]).filter(t=>!t.local),'參數',true);}
       catch{warn(child,'參數未解析',raw);}
     }
     do{
       const key=ident.exec(rest)?.[0];
       if(!key||!C.validName(key)||seenInst.has(key))fail('未解析或重複的實例');
       const [expression,tail]=takeParen(rest.slice(key.length).trim());
       let pairs=[];
       try{pairs=bindings(expression,known?.ports||[],'接腳',true);}
       catch{
         for(const part of P.splitTop(expression,',')){
           const implicit=/^\s*\.([A-Za-z_][A-Za-z0-9_$]*)\s*$/.exec(part);
           if(implicit)pairs.push([implicit[1],implicit[1]]);
           else try{pairs.push(...named(part,'接腳'));}catch{warn(key,'接腳連接，未解析',part);}
         }
       }
       let m=loaded.get(child);
       if(!m){
         m={id:'view_m'+p.modules.length,name:child,parameters:clone(known?.parameters||[]),ports:clone(known?.ports||[]),unknownModule:!known};
         m.ports.forEach((port,i)=>port.id='view_p'+i);
         p.modules.push(m);loaded.set(child,m);
         for(const port of m.ports)if(port.unknownWidth)warn(child+'.'+port.name,'位寬未知',port.rawDeclaration);
         if(!known)warn(child,'缺少子模組，方向未知',raw);
         else if(known.issues?.length&&!m.ports.some(t=>t.unknownWidth))warn(child,'模組部分宣告，未解析',known.issues.map(i=>i.message).join('\n'));
       }
       const id='view_i'+p.instances.length;
       p.instances.push({name:key,module:child,id,parameters:Object.fromEntries(overrides),unknownModule:!known});seenInst.add(key);
       const listed=new Set();
       for(const [port,expr] of pairs){
         if(listed.has(port)){warn(key+'.'+port,'重複接腳，未解析',expr);continue;}
         listed.add(port);
         if(!m.ports.some(x=>x.name===port)){
           m.ports.push({name:port,id:'view_p'+m.ports.length,range:'',direction:'unknown',unknownWidth:true,rawDeclaration:'.'+port+'('+expr+')'});
           if(known)warn(child+'.'+port,'缺少接腳宣告，方向及位寬未知',expr);
         }
         p.connections.push({id:'view_c'+p.connections.length,instance:id,port,expr});
       }
       if(!tail)break;
       if(tail[0]!==',')fail('實例後含未解析的敘述');
       rest=tail.slice(1).trim();
     }while(rest);
   }catch(e){warn(ident.exec(s)?.[0]||'Top',e.message,raw);}
 }
 implicitNets(p,used,net,top.netType||'wire',warn);
 // Keep nameable unknowns visible. Never use this view for code generation.
 const pars=new Set(p.parameters.map(x=>x.name));
 for(const a of p.assigns){
   let names;try{names=signalNames(a.expr)}catch{continue;}
   for(const name of names)if(!used.has(name)&&!pars.has(name)){
     net(name,'wire','',false,{unknownWidth:true});
     warn(name,'未找到訊號宣告，位寬未知',a.expr);
   }
 }
 return dep('WIURtlInference','rtl-inference').annotate(p,definitions,{takeParen,bindings});
}
function projectDiagram(p){return dep('WIURtlInference','rtl-inference').project(p);}
const api={analyze,restore,available,diagram,previewIntake,diagramCandidates,projectDiagram};root.WIURtlTopImport=api;
if(typeof module==='object')module.exports=api;
})(globalThis);
