/* Electrical inventory, built before grouping, filtering or routing.
 * A source-to-load dependency is not proof of a continuous wire. */
(function(root){
'use strict';
const C=root.WIUCore||(typeof require==='function'?require('./assembly-core'):null);
const intersects=(a,b)=>!a||!b||Math.max(a[0],b[0])<=Math.min(a[1],b[1]);
const id=(i,p)=>JSON.stringify([i,p]);
const pinName=p=>p.instanceName+'.'+p.pin;
function inspect(project,index){
 const p=C.projectView(project),nets=new Map(p.nets.map(n=>[n.name,n]));
 const params=Array.isArray(p.parameters)?p.parameters:Object.entries(p.parameters||{}).map(([name,value])=>({name,value}));
 const context=C.resolveParameters({parameters:params},{}).context;
 const problems=new Set(),bindings=new Map(),points=new Map(),loaded=new Set(),drivers=new Map(),loads=[],assigns=new Map(),paths=[];
 const names=new Map(p.instances.map(i=>[i.id,i.name]));
 const add=(map,key,item)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(item);};
 const refs=expr=>{
   if(nets.has(expr))return {parts:[{name:expr,bits:null}],direct:true};
   const ast=C.parseExpression(C.expandDefines(expr,project));
   const plain=n=>['ref','select','literal'].includes(n.kind)||(['concat','repeat'].includes(n.kind)&&n.parts.every(plain));
   const info=C.expressionInfo(ast,nets,context);
   return {parts:info.refs.map(r=>({name:r.name,bits:[r.low,r.high]})),direct:plain(ast),ast,width:info.width};
 };
 for(const end of index.ends)if(!end.top)points.set(id(end.instance,end.pin),end);
 // Always use the actual workbook records, including orphans and duplicates.
 for(const [i,c] of p.connections.entries()){
   const endpoint=points.get(id(c.instance,c.port)),label=(names.get(c.instance)||c.instance)+'.'+c.port;
   const entry={i,label,expr:String(c.expr||'').trim(),key:endpoint?.key,open:!String(c.expr||'').trim()};
   bindings.set(i,entry);
   if(!endpoint||loaded.has(endpoint.key)){problems.add(label+' · '+(endpoint?'重複綁定':'找不到接腳'));continue;}
   loaded.add(endpoint.key);
   connectPin(endpoint,entry.expr,i);
 }
 for(const end of index.ends)if(end.top)connectPin(end,end.net.name,null);
 function connectPin(detail,expr,i){
   if(!expr)return;
   try{
     const {parts,direct}=refs(expr);
     if(!direct&&detail.role!=='sink')throw Error('運算式不能作為驅動目標');
     for(const ref of parts){
       const record={...ref,detail,key:detail.key,role:detail.role,i,logic:!direct,expr};
       if(detail.role!=='sink')add(drivers,ref.name,record);
       if(detail.role!=='source')loads.push(record);
     }
   }catch(err){problems.add(pinName(detail)+' = '+expr+' · '+err.message);}
 }
 for(const a of p.assigns){
   const target=a.target.trim(),expr=a.expr.trim(),statement='assign '+target+' = '+expr;
   try{
     const lhs=refs(target),rhs=refs(expr);
     if(!lhs.direct||lhs.parts.length!==1||!['ref','select'].includes(lhs.ast?.kind||'ref'))throw Error('無法確定指定範圍');
     const t=lhs.parts[0];
     add(assigns,t.name,{...rhs,target:t,statement,expr});
   }catch(err){problems.add(statement+' · '+err.message);}
 }
 // Translate a slice of an alias to its source bits. Do not infer that a
 // partial output depends on all bits of a resized or rearranged alias.
 function translate(ref,a,src){
   if(!ref.bits&&!a.target.bits)return src.bits;
   if(!ref.bits)return src.bits;
   const srcRange=C.parseRange(nets.get(src.name).range,context);
   const dstRange=C.parseRange(nets.get(ref.name).range,context);
   const s=src.bits||[srcRange.low,srcRange.high],d=a.target.bits||[dstRange.low,dstRange.high];
   if(d[1]-d[0]!==s[1]-s[0])throw Error('切片寬度不相符');
   const flip=(srcRange.lsb>srcRange.msb)!==(dstRange.lsb>dstRange.msb);
   const map=n=>flip?s[1]-(n-d[0]):s[0]+n-d[0];
   return [map(Math.max(ref.bits[0],d[0])),map(Math.min(ref.bits[1],d[1]))].sort((x,y)=>x-y);
 }
 const seen=new Set();
 function trace(load,ref,logic,chain){
   if(seen.has(ref.name)){problems.add(pinName(load.detail)+' · 循環指定 '+ref.name);return;}
   const targets=assigns.get(ref.name)||[],sources=drivers.get(ref.name)||[];
   let found=false;
   for(const driver of sources){
     if(!intersects(driver.bits,ref.bits))continue;
     found=true;
     if(driver.key===load.key)continue;
     // An unknown pin is a passive contact, never an additional inferred driver.
     if(driver.role==='unknown'&&sources.some(x=>x.role==='source'))continue;
     if(driver.role==='unknown'&&load.role==='unknown'&&driver.key>load.key)continue;
     const from=driver,to={...load,bits:ref.bits};
     paths.push({from,to,net:logic?ref.name:load.name,logic,expression:chain.join('  ←  '),
       duplex:driver.role==='inout'&&load.role==='inout'});
   }
   for(const a of targets){
     if(!intersects(a.target.bits,ref.bits))continue;
     found=true;
     seen.add(ref.name);
     for(const src of a.parts){
       let bits=src.bits;
       try{
         if(a.direct&&a.parts.length===1&&['ref','select'].includes(a.ast?.kind||'ref'))bits=translate(ref,a,src);
         else if(a.direct&&ref.bits&&a.parts.length>1){
           const range=C.parseRange(nets.get(ref.name).range,context);
           if(ref.bits[0]!==range.low||ref.bits[1]!==range.high)throw Error('拼接後的部分範圍無法核對');
         }
         trace(load,{...src,bits},logic||!a.direct,chain.concat(a.statement));
       }catch(err){problems.add(pinName(load.detail)+' · '+a.statement+' · '+err.message);}
     }
     seen.delete(ref.name);
   }
   // Unconnected external outputs still have a boundary port. A named
   // internal load with no source cannot be presented as a routed wire.
   if(!found&&!load.detail.top&&load.role==='sink'&&nets.get(ref.name)?.direction==='wire')
     problems.add(pinName(load.detail)+' · '+ref.name+' 找不到對應驅動端');
 }
 for(const sink of loads)trace(sink,sink,sink.logic,sink.logic?[sink.expr]:[]);
 // Keep route orientation stable even when the first workbook row is a load.
 const order=new Map(index.ends.map((e,i)=>[e.key,i]));
 paths.sort((a,b)=>order.get(a.from.key)-order.get(b.from.key)||order.get(a.to.key)-order.get(b.to.key));
 return {bindings,paths,problems,nets,context};
}
function coverage(data,scene){
 const audit=data.audit;if(!audit)return {total:0,shown:0,problems:[]};
 const shown=new Set(),seen=new Set(),miss=new Set(audit.problems);
 const blocked=new Set((scene.warnings||[]).filter(w=>w.kind==='route'||(!w.kind&&w.key)).map(w=>w.key));
 for(const e of scene.edges||[]){
   for(const m of e.members||[]){
     if(!blocked.has(e.key))for(const i of m.bindingIds||[])shown.add(i);
     for(const i of m.pathIds||[])seen.add(i);
   }
 }
 // A layer may hide modeled paths. It must not mask dependencies lost by the model.
 if(!scene.flow||scene.active!=='all'||scene.focus||scene.hide?.size)
   for(const e of data.edges)for(const m of e.members)for(const i of m.pathIds||[])
     if(!scene.expectedPaths?.has(i))seen.add(i);
 for(const [i,record] of audit.paths.entries()){
   const boundaryOnly=record.from.detail.top&&record.to.detail.top;
   if((boundaryOnly||!seen.has(i))&&!record.duplex)
     miss.add(pinName(record.from.detail)+' → '+pinName(record.to.detail)+' · '+record.net);
 }
 return {total:audit.bindings.size,shown:shown.size,problems:[...miss]};
}
const api={inspect,coverage};root.WIUDiagramBindings=api;if(typeof module==='object')module.exports=api;
})(globalThis);

