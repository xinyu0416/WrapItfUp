/* Conservative, data-only wiring suggestions. Every candidate needs review. */
(function(root,factory){const api=factory(root);root.WIUConnectionReview=api;if(typeof module==='object')module.exports=api;})(globalThis,function(root){
'use strict';
const dep=(key,file)=>root[key]||(typeof require==='function'?require('./'+file):null),C=()=>dep('WIUCore','assembly-core'),A=()=>dep('WIUActions','assembly-actions'),I=()=>dep('WIUImportReview','import-review-r118');
function identity(name,instance=''){
 const parts=String(name).split('_'),last=parts.at(-1),hit=/^(?:p|port|lane|ch|channel)?(\d+)$/i.exec(last);
 let channel=hit?.[1]??null;if(hit)parts.pop();
 if(channel===null)channel=/(?:^|_)(?:p|port|lane|ch|channel|inst)_?(\d+)$/i.exec(instance)?.[1]??null;
 return {base:parts.join('_'),channel};
}
function match(a,b){const x=identity(a.port||a.name,a.instanceName),y=identity(b.port||b.name,b.instanceName);return x.base===y.base&&(x.channel===null||y.channel===null||x.channel===y.channel);}
function suggestions(project){
 const pins=[...I().pinMap(project).values()],top=C().resolveParameters({parameters:C().projectView(project).parameters||[]},{}).context;
 const netRows=project.nets.map(n=>{let width,error;try{width=C().parseRange(C().expandDefines(n.range,project),top).width;}catch(e){error=e.message;}return {...n,width,error};});
 const netMap=new Map(netRows.map(n=>[n.name,n])),drivers=new Map(),inputs=new Map();
 const options=[],rows=[],domains=new Map(),reserved=new Set([...project.nets.map(n=>n.name),...project.instances.map(i=>i.name),...Array.isArray(project.parameters)?project.parameters.map(x=>x.name):Object.keys(project.parameters||{})]),suffix=new Map();
 const unique=base=>{let name=base,i=suffix.get(base)||2;while(reserved.has(name))name=base+'_'+i++;suffix.set(base,i);reserved.add(name);return name;};
 const index=(map,pin)=>{const name=identity(pin.port||pin.name,pin.instanceName).base;if(!map.has(name))map.set(name,[]);map.get(name).push(pin);};
 for(const p of pins)if(p.direction==='output'&&!p.error&&p.expr!=='')index(drivers,p);
 for(const n of netRows)if(n.direction==='input'&&!n.error)index(inputs,n);
 function option(row,candidate){
   candidate.id='option_'+options.length;candidate.target=row.pin;
   options.push(candidate);row.candidates.push(candidate);return candidate;
 }
 for(const sink of pins){
   if(sink.expr!==null||!['input','output','inout'].includes(sink.direction))continue;
   const row={index:rows.length,pin:sink,candidates:[],reason:sink.error|| (sink.direction==='inout'?'雙向接腳需人工確認三態與驅動':'')};
   rows.push(row);
   if(sink.error||sink.direction==='inout')continue;
   const input=sink.direction==='input',domain=input&&/(?:^|_)(?:[a-z]*clk|clock|[a-z]*rst|reset)(?:_?[nb]|_?bar)?\d*(?:_|$)/i.test(sink.port);
   const {base,channel}=identity(sink.port,sink.instanceName);
   if(input){
     for(const n of inputs.get(base)||[])if(n.width===sink.width&&!!n.signed===!!sink.signed&&match(sink,n))option(row,{kind:'existing',sourceLabel:'Top.'+n.name,net:n.name,reason:'沿用 Top input · '+n.name+' → '+sink.instanceName+'.'+sink.port});
     for(const source of drivers.get(base)||[]){
       if(source.instance===sink.instance||source.width!==sink.width||!!source.signed!==!!sink.signed||!match(source,sink))continue;
       if(source.expr!==null&&!/^[A-Za-z_][\w$]*$/.test(source.expr))continue;
       const existing=netMap.get(source.expr);
       if(source.expr!==null&&!existing)continue;
       if(existing&&(existing.direction==='input'||existing.error||existing.width!==sink.width||!!existing.signed!==!!sink.signed))continue;
       const sc=identity(source.port,source.instanceName).channel;
       option(row,{kind:'internal',source,sourceLabel:source.instanceName+'.'+source.port,net:existing?.name||null,reason:'output → input · '+sink.width+' bit'+(sc!==null&&channel!==null?' · 通道 '+channel+' 相符':' · 請確認通道與用途')});
     }
   }
   const direction=sink.direction,existing=netMap.get(sink.port);
   const same=existing&&existing.direction===direction&&existing.width===sink.width&&!!existing.signed===!!sink.signed&&!existing.error;
   if(!row.candidates.length||!input||domain){
     const use=!!same&&!domain,net=use?existing.name:unique(sink.port);
     const o=option(row,{kind:use?'existing':'top',sourceLabel:input?'Top.'+net:sink.instanceName+'.'+sink.port,net,direction,reason:(use?'沿用':'新增')+' Top '+direction+' · '+net});
     if(domain)row.separate=o.id;
   }
   if(domain){
     const key=sink.port+'::'+sink.width+'::'+!!sink.signed;
     if(!domains.has(key))domains.set(key,{port:sink.port,width:sink.width,signed:sink.signed,rows:[],existing:!!same});
     domains.get(key).rows.push(row);
   }
 }
 const groups=[...domains.values()].filter(g=>g.rows.length>1);
 for(const group of groups){
   group.net=group.existing?group.port:group.rows[0].candidates.find(o=>o.id===group.rows[0].separate).net;
   for(const row of group.rows){
     const shared=row.candidates.find(o=>o.net===group.net&&o.kind!=='internal')||option(row,{kind:'top',direction:'input',sourceLabel:'Top.'+group.net,net:group.net,reason:'與其他接腳共用 Top.'+group.net+' · 請確認同域'});
     row.shared=shared.id;
   }
 }
 return {rows,options,groups};
}
// The bulk checkbox is stricter than the manual channel-based candidate list.
// Keep clock/reset domains, aliases, Top creation and uncertain matches manual.
function exactMatches(project,plan){
 const nets=new Map(project.nets.map(n=>[n.name,n]));
 const canonical=p=>String(p.range||'').replace(/\s/g,'');
 return plan.rows.filter(r=>{
  const p=r.pin,o=r.candidates[0];
  if(p.direction!=='input'||r.separate||r.candidates.length!==1||o.kind==='top'||/(?:clk|clock|reset|rst)/i.test(p.port))return false;
  const existing=nets.get(o.net);
  if(o.kind==='existing')return existing?.direction==='input'&&existing.name===p.port&&canonical(existing)===canonical(p);
  if(o.kind!=='internal'||o.source.port!==p.port||canonical(o.source)!==canonical(p))return false;
  if(identity(p.port,p.instanceName).channel!==identity(o.source.port,o.source.instanceName).channel)return false;
  if(existing)return existing.direction!=='inout'&&canonical(existing)===canonical(p);
  // The original internal-net creator emits descending zero-based ranges.
  return canonical(p)===(p.width===1?'':'['+(p.width-1)+':0]');
 });
}
function apply(project,optionIds){
 const p=project,plan=suggestions(project),choices=new Map(plan.options.map(o=>[o.id,o])),options=optionIds.map(id=>choices.get(id)),sharedInputs=new Map();
 if(options.some(o=>!o))throw Error('接線候選已變更，請重新預覽。');
 const targets=new Set(),sourceNets=new Map(),changes=[],nets=[],reserved=new Set([...p.nets.map(n=>n.name),...p.instances.map(i=>i.name),...Array.isArray(p.parameters)?p.parameters.map(x=>x.name):Object.keys(p.parameters||{})]),usedIds=new Set(p.nets.map(n=>n.id));
 const create=(name,width,direction,signed)=>{let n=name,i=2;while(reserved.has(n))n=name+'_'+i++;reserved.add(n);let id='review_net_'+n;while(usedIds.has(id))id+='_' ;usedIds.add(id);const row={id,name:n,range:width===1?'':'['+(width-1)+':0]',direction,signed:!!signed,group:'',comment:''};nets.push(row);return n;};
 for(const o of options){const target=o.target,key=target.instance+'::'+target.port;if(targets.has(key))throw Error('同一接腳不能選擇多個候選。');targets.add(key);
  let net=o.net;
  if(o.kind==='internal'){
   const sk=o.source.instance+'::'+o.source.port;
   net=net||sourceNets.get(sk);
   if(!net){net=create(o.source.instanceName+'_'+o.source.port,o.source.width,'wire',o.source.signed);sourceNets.set(sk,net);changes.push({instance:o.source.instance,port:o.source.port,expr:net});}
  }else if(o.kind==='top'){net=sharedInputs.get(o.net)||create(o.net,target.width,o.direction,target.signed);if(o.direction==='input'){sharedInputs.set(o.net,net);o.sourceLabel='Top.'+net;}}
  o.net=net;changes.push({instance:target.instance,port:target.port,expr:net});
 }
 const assigned=new Map();for(const c of changes){const key=c.instance+'::'+c.port;if(assigned.has(key)&&assigned.get(key)!==c.expr)throw Error('同一來源被指定到不同 net，請擇一接線或先建立共用 net。');assigned.set(key,c.expr);}
 const dedup=[...new Map(changes.map(c=>[c.instance+'::'+c.port,c])).values()];
 const next=dep('WIUCommands','commands/connection').connection.apply(project,dedup,{nets}).project;
 const key=i=>i.code+'|'+JSON.stringify(i.ref)+'|'+i.message,before=new Set(C().validate(project).filter(i=>i.severity==='error').map(key));
 const errors=C().validate(next).filter(i=>i.severity==='error'&&!before.has(key(i))&&i.code!=='UNCONFIGURED_PIN');
 if(errors.length)throw Error(errors.map(i=>i.message).join('\n'));
 return {project:next,changes:dedup,nets,options};
}
return {identity,suggestions,exactMatches,apply};
});
