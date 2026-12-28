/* Projection for partial RTL only. Neither synthetic blocks nor inferred
   electrical directions are ever written to the editable design. */
(function(root){
'use strict';
const dep=(key,file)=>root[key]||(typeof require==='function'?require('./'+file):null);
const C=dep('WIUCore','assembly-core'),P=dep('WIUParser','assembly-parser');
const clone=data=>JSON.parse(JSON.stringify(data));
const names=(text,nets)=>[...new Set((text.match(/[a-zA-Z_][\w$]*/g)||[]).filter(k=>nets.has(k)))];
const blank=s=>s.replace(/[^\n]/g,' ');
const safe=s=>s.replace(/"(?:\\.|[^"\\])*"|(?:\d+)?'[sS]?[bodhBODH][\w?]+/g,blank);
const context=p=>C.resolveParameters({parameters:p.parameters||[]},{}).context;
const desc=(read,write)=>'讀 '+(read.join('、')||'—')+', 寫 '+(write.join('、')||'—');
function behavior(raw,nets){
 // Only assignments outside event controls/conditions are writes.
 // The first '<=' in "if (a <= b) q <= d;" is a comparison.
 const source=safe(raw),writes=new Set(),remove=[],stack=[];
 const tok=/[A-Za-z_][\w$]*|<=|===?|!==?|>=|[(){}[\]=;]/g;
 let hit,lhs=null,brackets=0,parens=0,rhs=false;
 while((hit=tok.exec(source))){
   const word=hit[0];
   if(word===';'){lhs=null;rhs=false;continue;}
   // A further <= after the assignment is a relational expression.
   if(rhs)continue;
   if(word==='('){parens++;lhs=null;continue;}
   if(word===')'){parens--;lhs=null;continue;}
   if(parens)continue;
   if(word==='['){brackets++;continue;}
   if(word===']'){brackets--;continue;}
   if(brackets)continue;
   if(word==='{'){stack.push([]);continue;}
   if(word==='}'){const list=stack.pop()||[];if(stack.length)stack.at(-1).push(...list);lhs=list;continue;}
   if(word==='='||word==='<='){
     for(const part of lhs||[]){writes.add(part.name);remove.push(part);}
     lhs=null;rhs=true;continue;
   }
   lhs=nets.has(word)?[{name:word,start:hit.index,end:tok.lastIndex}]:null;
   if(stack.length&&lhs)stack.at(-1).push(...lhs);
 }
 let last=0,parts=[];
 for(const part of remove){parts.push(source.slice(last,part.start),' ');last=part.end;}
 parts.push(source.slice(last));
 const stripped=parts.join(''),event=/^\s*always\w*\s*@\s*(?:\(([^)]*)\)|(\*|[\w$]+))/.exec(stripped);
 const control=event?names(event[0],nets):[];
 // A level-sensitive process may use an input both in its sensitivity
 // list and in its data expression. Keep such inputs in the read list.
 const edges=event?new Set([...event[0].matchAll(/\b(?:posedge|negedge)\s+([a-zA-Z_][\w$]*)/g)].map(m=>m[1])):new Set();
 const reads=names(stripped.slice(event?.[0].length||0),nets).filter(n=>!edges.has(n));
 return {reads,writes:[...writes],control};
}
function repeatCount(header,ctx){
 const [init,cond,step]=P.splitTop(header,';').map(x=>x.replace(/\s+/g,''));
 const a=/^(?:genvar)?([A-Za-z_][\w$]*)=(.+)$/.exec(init);
 const b=/^([A-Za-z_][\w$]*)(<=|>=|<|>)(.+)$/.exec(cond);
 if(!a||!b||a[1]!==b[1]||!step)return null;
 const id=a[1],sign=b[2].startsWith('<')?1:-1;
 let jump;
 if([id+'++','++'+id].includes(step))jump=1;
 else if([id+'--','--'+id].includes(step))jump=-1;
 else {
   const m=/^([A-Za-z_][\w$]*)(?:=([A-Za-z_][\w$]*)([+-])|([+-])=)(.+)$/.exec(step);
   if(!m||m[1]!==id||(m[2]&&m[2]!==id))return null;
   jump=((m[3]||m[4])==='+'?1:-1)*C.evaluateInteger(m[5],ctx);
 }
 if(jump*sign<=0)return null;
 const distance=sign*(C.evaluateInteger(b[3],ctx)-C.evaluateInteger(a[2],ctx))+(b[2].length===2?1:0);
 const count=Math.max(0,Math.ceil(distance/Math.abs(jump)));
 return Number.isSafeInteger(count)?count:null;
}
// Summarize a simple generate-for body once. Do not expand iterations or
// select branches. Keep the original expression in the issue record.
function loops(raw,ctx,definitions,{takeParen,bindings}){
 const result=[],src=raw.replace(/"(?:\\.|[^"\\])*"/g,blank).replace(/^\s*generate\b/,'').replace(/\bendgenerate\s*$/,'');
 let rest=src.trim();
 while(rest){
   rest=rest.replace(/^genvar\s+[^;]+;\s*/,'');
   if(!/^for\s*\(/.test(rest))break;
   const [header,tail]=takeParen(rest.replace(/^for\s*/,''));
   const variable=/^(?:\s*genvar\s+)?\s*([A-Za-z_][\w$]*)\s*=/.exec(header)?.[1];
   let count=null;
   try{count=repeatCount(header,ctx);}catch{}
   let body='';
   if(/^begin\b/.test(tail)){
     const opener=/^begin\b(?:\s*:\s*[A-Za-z_][\w$]*)?/.exec(tail)[0];
     const end=/\b(?:begin|end)\b/g;end.lastIndex=opener.length;
     let depth=1,t;
     while((t=end.exec(tail))){depth+=t[0]==='begin'?1:-1;if(depth===0)break;}
     if(!t)break;
     body=tail.slice(opener.length,t.index);
     rest=tail.slice(end.lastIndex).replace(/^\s*:\s*[A-Za-z_][\w$]*/,'').trim();
   }else{
     const stop=tail.indexOf(';');if(stop<0)break;
     body=tail.slice(0,stop);rest=tail.slice(stop+1).trim();
   }
   if(count===0||/\b(?:if|case|for|always\w*|generate|function)\b/.test(body))continue;
   for(const line of P.splitTop(body,';')){
     let row=line.trim();
     const type=/^([A-Za-z_][\w$]*)\s*/.exec(row);
     if(!type||!C.validName(type[1]))continue;
     row=row.slice(type[0].length);
     if(row.startsWith('#'))row=takeParen(row.slice(1).trim())[1];
     const label=/^([A-Za-z_][\w$]*)\s*(?=\()/.exec(row);
     if(!label)continue;
     const known=definitions.get(type[1]);
     const [expr,extra]=takeParen(row.slice(label[0].length));
     if(extra)continue;
     const ports=bindings(expr,known?.ports||[],'接腳',true).map(([name,wire])=>{
       const declaration=known?.ports?.find(p=>p.name===name);
       // One repeated bus stands for the full set of generated bit contacts.
       const ref=wire.replace(/\[([^\]]*)\]/g,(whole,s)=>variable&&(s.match(/[A-Za-z_][\w$]*/g)||[]).includes(variable)?'':whole);
       return {name,expr:ref,raw:wire,direction:declaration?.direction||'unknown'};
     });
     result.push({name:label[1],type:type[1],ports,repeat:count===null?'重複實例':'×'+count,unknownModule:!known});
   }
 }
 return result;
}
function annotate(p,definitions,helpers){
 const nets=new Map(p.nets.map(n=>[n.name,n])),ctx=context(p);
 for(const issue of p.readOnlyDiagram.issues){
   if(issue.reason.startsWith('缺少子模組')){
     issue.kind='missing';issue.reason='缺少定義, 僅依 Top 接線推測';continue;
   }
   if(/^always\w*$/.test(issue.name)&&issue.raw){
     const summary=behavior(issue.raw,nets);
     Object.assign(issue,{kind:'behavior',...summary});
     issue.reason=desc(summary.reads,summary.writes)+(summary.control.length?' · 事件 '+summary.control.join('、'):'')+' · 行為未展開';
   }
   if((issue.name==='generate'||issue.name==='for')&&issue.raw){
     let children=[];
     try{children=loops(issue.raw,ctx,definitions,helpers);}catch{}
     if(!children.length)continue;
     issue.kind='repeat';issue.children=children;
     issue.reason=children.map(x=>x.name+' '+x.repeat).join('、')+' · 重複實例, 未展開';
   }
 }
 return p;
}
const channels=/(?:^|_)(aw(?:addr|valid|ready|id|len|size|burst|cache|prot|qos|region|lock|user)|ar(?:addr|valid|ready|id|len|size|burst|cache|prot|qos|region|lock|user)|w(?:data|strb|valid|ready|last|id|user)|r(?:data|resp|valid|ready|last|id|user)|b(?:resp|valid|ready|id|user)|p(?:addr|sel\d*|enable|write|wdata|rdata|strb|ready|slverr|prot)|h(?:addr|trans|write|size|burst|prot|mastlock|wdata|readyout|ready|rdata|resp|sel\d*)|valid|ready|vld|rdy|data|payload|keep|last|sop|eop|strb|user|resp|err|id|dest)(?=_|$)/i;
function protocol(name){
 const match=channels.exec(name);
 if(!match)return null;
 const field=match[1].toLowerCase();
 const type=/^(valid|ready|vld|rdy|data|payload|keep|last|sop|eop|strb|user|resp|err|id|dest)$/.test(field)?'stream':field[0]==='p'?'apb':field[0]==='h'?'ahb':'axi';
 const stem=name.slice(0,match.index)+name.slice(match.index+match[0].length).replace(/^_(?:in|out|i|o)$/i,'');
 let back;
 if(type==='axi')back=/^(awready|arready|wready|b(?!ready)|r(?!ready))/.test(field);
 else if(type==='apb')back=/^(prdata|pready|pslverr)$/.test(field);
 else if(type==='ahb')back=/^(hready|hreadyout|hrdata|hresp)$/.test(field);
 else back=/^(ready|rdy)$/.test(field);
 return {field,type,stem:stem.toLowerCase(),back};
}
const initiator=/(?:^|_)(?:master|mst|manager|m|ma|m(?:axi|apb|ahb)|tx|send|out)\d*(?:_|$)/i;
const responder=/(?:^|_)(?:slave|slv|subordinate|s|sa|s(?:axi|apb|ahb)|rx|recv|in)\d*(?:_|$)/i;
const fieldRole=(pin,channel)=>{
 const direct=/^(?:i|in)_|_(?:i|in)$/i.test(pin)?'input':/^(?:o|out)_|_(?:o|out)$/i.test(pin)?'output':null;
 if(direct)return direct;
 if(!channel)return null;
 const suffix=/(?:^|_)(axi|apb|ahb)([ms])\d*(?=_|$)/i.exec(pin);
 if(suffix&&suffix[1].toLowerCase()===channel.type)return (suffix[2].toLowerCase()==='m')!==channel.back?'output':'input';
 const master=initiator.test(pin),slave=responder.test(pin);
 return master===slave?null:master!==channel.back?'output':'input';
};
function knownInitiator(instance,type){
 const name=instance.module+'_'+instance.name;
 if(type==='stream'){
   if(/(?:^|_)(?:src|source|producer|sender|tx|gen)\d*(?:_|$)/i.test(name))return 1;
   if(/(?:^|_)(?:dst|sink|consumer|receiver|rx)\d*(?:_|$)/i.test(name))return -1;
 }else if(type==='axi'||type==='ahb'){
   if(/(?:^|_)(?:dma|cpu|gpu|npu|core|master|mst)\d*(?:_|$)/i.test(name))return 1;
   if(/(?:^|_)(?:sram|dram|mem|ddr|slave|slv)\d*(?:_|$)/i.test(name))return -1;
 }else if(type==='apb'){
   if(/(?:^|_)(?:xbar|bridge|fabric|master|mst)\d*(?:_|$)/i.test(name))return 1;
   if(/(?:^|_)(?:regs?|slave|slv|csr)\d*(?:_|$)/i.test(name))return -1;
 }
 return 0;
}
function set(contact,direction,why){
 if(!contact.open||contact.direction!=='unknown'||!direction)return false;
 contact.direction=direction;contact.reason=why;return true;
}
function resolveLane(lane){
 const {owners,type,items}=lane;
 if(owners.length!==2||(type==='stream'&&!items.some(c=>/^(ready|valid|vld|rdy)$/.test(c.channel.field))))return;
 const master=new Set();
 for(const c of items){
   const d=c.direction==='unknown'?fieldRole(c.conn.port,c.channel):c.direction;
   if(!d||d==='inout')continue;
   const source=(d==='output')!==c.channel.back;
   master.add(source?c.instance:owners.find(i=>i!==c.instance));
 }
 if(!master.size){
   const votes=owners.map(i=>knownInitiator(i,type));
   if(votes[0]!==votes[1])master.add(owners[votes[0]>votes[1]?0:1]);
 }
 if(master.size!==1)return;
 for(const c of items)set(c,master.has(c.instance)!==c.channel.back?'output':'input','依 '+(type==='stream'?'valid / ready':type.toUpperCase())+' 介面角色');
}
function infer(p,nets,ctx){
 const modules=new Map(p.modules.map(m=>[m.name,m])),instances=new Map(p.instances.map(i=>[i.id,i]));
 const ports=new Map(p.modules.map(m=>[m.name,new Map(m.ports.map(port=>[port.name,port]))]));
 const signals=new Map(p.nets.map(n=>[n.name,{net:n,source:n.direction==='input',sink:n.direction==='output',pins:[]}]));
 const rawInfo=expr=>{try{return C.expressionInfo(expr,nets,ctx);}catch{return null;}};
 const contacts=[],byPort=new Map(),lanes=new Map();
 for(const a of p.assigns){
   for(const name of names(a.target,nets))signals.get(name).source=true;
   for(const name of names(a.expr,nets))signals.get(name).sink=true;
 }
 for(const conn of p.connections){
   const instance=instances.get(conn.instance),m=modules.get(instance?.module),port=ports.get(instance?.module)?.get(conn.port);
   if(!port||!conn.expr)continue;
   const info=rawInfo(conn.expr),open=m.unknownModule&&port.direction==='unknown';
   const refs=info?[...new Set(info.refs.map(r=>r.name))]:names(conn.expr,nets);
   const direct=info?.lvalue&&refs.length===1;
   const entry={conn,instance,port,info,open,direction:port.direction,reason:'',direct};
   if(open||m.behavior||m.repeat){
     if(!byPort.has(port))byPort.set(port,[]);
     byPort.get(port).push(entry);
   }
   if(open&&info&&!info.lvalue)set(entry,'input','運算式或常數只能輸入');
   for(const ref of refs)signals.get(ref)?.pins.push(entry);
   if(!direct)continue;
   const net=nets.get(refs[0]);
   entry.channel=protocol(net.name)||protocol(conn.port);
   if(net.direction==='input')set(entry,'input','接到 Top input');
   if(net.direction==='inout')set(entry,'inout','接到 Top inout');
   if(!entry.channel){
     const pin=conn.port,owner=instance.name+'_'+m.name;
     if(/(?:^|_)(?:clk\w*|clock\w*|[psah]?rst\w*|[psah]?reset\w*)(?:_|$)/i.test(pin)&&/(?:^|_)(?:crg|pll|clkgen|clockgen|clk_gen|clock_gen)(?:_|$)/i.test(owner))set(entry,'output','依時脈分配角色');
     else if(/(?:^|_)(?:clk\w*|clock\w*|[psah]?rst\w*|[psah]?reset\w*)(?:_|$)/i.test(pin)&&!fieldRole(pin,null))set(entry,'input','依時脈或重置接腳名稱');
   }
   // Suffix/prefix i/o describes a pin, not its AXI channel role.
   set(entry,fieldRole(conn.port,null),'依接腳方向字首或字尾');
   contacts.push(entry);
 }
 function settle(){
   for(const {pins,net,source,sink} of signals.values()){
     if(net.direction==='inout')continue;
     const unknown=pins.filter(k=>k.open&&k.direct&&k.direction==='unknown');
     if(!unknown.length)continue;
     // Different instances may be the only possible drivers of disjoint
     // output slices. A driver on [3] says nothing about the driver of [0].
     const sliced=pins.some(k=>k.info?.ast.kind==='select');
     if(!sliced){
       if(source||pins.some(k=>k.direction==='output')){
         for(const c of unknown)set(c,'input','已有驅動端');
       }else if(unknown.length===1&&(sink||pins.some(k=>k.direction==='input'))&&
                !pins.some(other=>other!==unknown[0]&&(other.direction==='unknown'||other.direction==='inout'))){
         set(unknown[0],'output',net.direction==='output'?'接到 Top output':'唯一可能驅動端');
       }
       continue;
     }
     const overlap=(a,b)=>a.info.refs.some(l=>l.name===net.name&&
       (!b.info||b.info.refs.some(r=>r.name===net.name&&l.high>=r.low&&r.high>=l.low)));
     for(const c of unknown){
       const relevant=pins.filter(other=>overlap(c,other));
       if(source||relevant.some(other=>other.direction==='output'))set(c,'input','已有驅動端');
       else if((sink||relevant.some(other=>other.direction==='input'))&&
               !relevant.some(other=>other!==c&&(other.direction==='unknown'||other.direction==='inout'))){
         set(c,'output',net.direction==='output'?'接到 Top output':'唯一可能驅動端');
       }
     }
   }
 }
 settle();
 for(const [wire,{pins}] of signals){
   const direct=pins.filter(c=>c.direct);
   const owners=[...new Set(direct.map(c=>c.instance))];
   if(owners.length!==2)continue;
   const channel=protocol(wire)||direct.find(c=>c.channel)?.channel;
   if(!channel)continue;
   const key=JSON.stringify([owners.map(i=>i.id).sort(),channel.type,channel.stem]);
   if(!lanes.has(key))lanes.set(key,{type:channel.type,owners,items:[]});
   for(const c of direct){c.channel=channel;lanes.get(key).items.push(c);}
 }
 for(const lane of lanes.values())resolveLane(lane);
 for(const c of contacts){
   if(/(?:^|_)(?:sync|dff|ff|reg|flop)\d*(?:_|$)/i.test(c.instance.name+'_'+c.instance.module)){
     if(/^q(?:n|b)?$/i.test(c.conn.port))set(c,'output','依暫存器輸出接腳');
     if(/^d$/i.test(c.conn.port))set(c,'input','依暫存器輸入接腳');
   }
 }
 settle();
 for(const [port,list] of byPort){
   for(const c of list){
     const known=!!c.info&&c.info.refs.every(r=>!nets.get(r.name)?.unknownWidth);
     const width=known?c.info.width:null;
     const view={direction:c.direction,inferred:!!c.reason,width,range:width>1?'['+(width-1)+':0]':'',unknownWidth:!known,inference:c.reason};
     if(c.direct&&known&&nets.has(c.conn.expr)&&!/[a-zA-Z_$]/.test(nets.get(c.conn.expr).range||''))view.range=nets.get(c.conn.expr).range||'';
     c.conn.viewPort=view;
   }
   const first=list[0].conn.viewPort;
   if(list.every(x=>x.conn.viewPort.direction===first.direction&&x.conn.viewPort.width===first.width))Object.assign(port,first);
   for(const c of list)if(c.conn.viewPort.inferred)modules.get(c.instance.module).inferred=true;
 }
}
// Keep synthetic contacts out of the saved, user-authored instance list.
// Stable IDs allow a user to drag a summary and recover the position on reopen.
function project(candidate){
 if(!candidate?.readOnlyDiagram)return candidate;
 const p=clone(candidate),nets=new Map(p.nets.map(n=>[n.name,n])),ctx=context(p);
 const used=new Set([...p.instances.map(i=>i.name),...p.modules.map(m=>m.name),p.top,...nets.keys()]);
 const unique=base=>{let s=base,i=0;while(used.has(s))s=base+'_'+(++i);used.add(s);return s;};
 const summaries=p.readOnlyDiagram.issues||[];
 const referenced=new Set(p.connections.flatMap(c=>names(c.expr||'',nets)));
 for(const issue of summaries)if(issue.kind==='repeat')for(const child of issue.children)
   for(const port of child.ports)for(const net of names(port.expr,nets))referenced.add(net);
 // An assign alias can connect an always output to a downstream module.
 const upstream=new Map();
 for(const a of p.assigns){
   for(const k of names(a.target,nets)){
     if(!upstream.has(k))upstream.set(k,[]);
     upstream.get(k).push(...names(a.expr,nets));
   }
 }
 for(const issue of summaries)if(issue.kind==='behavior')for(const k of issue.writes){
   if(!upstream.has(k))upstream.set(k,[]);
   upstream.get(k).push(...issue.reads,...issue.control);
 }
 for(const target of referenced)for(const n of upstream.get(target)||[])referenced.add(n);
 let index=0;
 function add(issue,label,ports,extra){
   const k=index++,id='view_aux_'+k;
   const type=unique('wiu_summary_'+k);
   const mod={id:'view_aux_m'+k,name:type,parameters:[],ports:[],...extra};
   const instance={id,name:unique('view_summary_'+k),displayName:label,module:type,parameters:{}};
   for(const port of ports){
     if(!port.expr)continue;
     const n=mod.ports.length;
     mod.ports.push({id:'view_aux_p'+n,name:port.name,range:'',direction:port.direction,unknownWidth:true,rawDeclaration:port.raw||port.expr});
     p.connections.push({id:'view_aux_c'+k+'_'+n,instance:id,port:port.name,expr:port.expr});
   }
   p.modules.push(mod);p.instances.push(instance);
   issue.linked=true;
 }
 let count=0;
 for(const issue of summaries){
   if(issue.kind==='behavior'){
     if(!issue.writes.some(x=>referenced.has(x)))continue;
     const ports=[];
     for(const key of new Set([...issue.reads,...issue.control]))ports.push({name:'read_'+key,direction:'input',expr:key});
     for(const key of issue.writes)ports.push({name:'write_'+key,direction:'output',expr:key});
     const summary=desc(issue.reads,issue.writes);
     const label=issue.name+(++count>1?' '+count:'');
     const short=xs=>xs.length>2?xs.slice(0,2).concat('+'+(xs.length-2)):xs;
     add(issue,label,ports,{behavior:true,desc:summary.length>52?desc(short(issue.reads),short(issue.writes)):summary});
   }
   if(issue.kind==='repeat')for(const child of issue.children){
     add(issue,child.name+' '+child.repeat,child.ports,{repeat:child.repeat,desc:child.type,unknownModule:child.unknownModule});
   }
 }
 infer(p,nets,ctx);
 return p;
}
const api={annotate,project};root.WIURtlInference=api;
if(typeof module==='object')module.exports=api;
})(globalThis);
