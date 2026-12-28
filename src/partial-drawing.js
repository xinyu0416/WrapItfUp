(function(root){
'use strict';
const dep=(key,path)=>root[key]||require('./'+path);
const diagram=dep('WIUGroupDiagram','group-diagram'),flow=dep('WIUArchitectureFlow','architecture-flow');
const pins=dep('WIUGraphWiring','graph-wiring');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const en=()=>root.document?.documentElement?.lang==='en';
function notice(t){
 if(!en())return t;
 const translated=String(t||'').replaceAll('行為未展開','behavior not expanded').replaceAll('事件 ','event ').replaceAll('讀 ','reads ').replaceAll('寫 ','writes ').replaceAll('未解析','unresolved').replaceAll('區塊','block').replaceAll('位寬未知','unknown width').replaceAll('方向未知','unknown direction').replaceAll('推測','inferred').replaceAll('缺少定義','missing definition').replaceAll('，',', ');
 return /[\u4e00-\u9fff]/.test(translated)?'Unresolved logic or missing declaration. Inspect the source.':translated;
}
function model(candidate){
 if(!candidate?.readOnlyDiagram)throw Error('需要唯讀圖面');
 const imp=dep('WIURtlTopImport','rtl-top-import'),p=imp.projectDiagram?imp.projectDiagram(candidate):candidate;
 const issues=p.readOnlyDiagram.issues||[],modules=new Map(p.modules.map(m=>[m.name,m]));
 const instances=new Map(p.instances.map(i=>[i.id,i])),columns=Math.max(2,Math.ceil(Math.sqrt(p.instances.length*1.4)));
 const placed=p.instances.map((instance,i)=>({instance,module:modules.get(instance.module),x:i%columns*400,y:Math.floor(i/columns)*240,width:224,height:104}));
 const points={},pinRows=[],ends=pins.endpoints(p).map(e=>{
   const port=e.top?e.net:{...e.port,...e.connection?.viewPort};
   const dir=port.direction,unknown=dir==='unknown';
   points[e.key]={side:dir==='output'?'right':'left'};
   const role=unknown?'unknown':e.top?e.role:dir==='output'?'source':dir==='input'?'sink':e.role;
   const width=port.unknownWidth?null:port.width??e.width;
   if(!e.top&&(unknown||port.unknownWidth||modules.get(instances.get(e.instance)?.module)?.unknownModule)){
     const reason=[unknown?'方向未知':dir+(port.inferred?' (推測)':''),width?width+'b':'位寬未知',e.expr||''].filter(Boolean).join(' · ');
     pinRows.push({name:e.instanceName+'.'+port.name,reason,raw:port.rawDeclaration});
   }
   return {...e,port:e.top?undefined:port,group:'—',pin:port.name,instanceName:e.top?'Top':e.instanceName,direction:dir,
     range:port.range,role,width,unknownWidth:!!port.unknownWidth,inferred:!!port.inferred};
 });
 const data=diagram.model(p,{ends,viewLayout:{points,placed}});
 for(const n of data.nodes){
   const m=modules.get(n.module),inst=instances.get(n.instanceId);
   n.unknownModule=!!m?.unknownModule;n.behavior=!!m?.behavior;n.repeat=m?.repeat;
   n.desc=notice(m?.desc||'');n.name=inst?.displayName||n.name;
   if(n.repeat&&!n.name.includes(n.repeat))n.name+=' '+n.repeat;
 }
 const items=issues.concat(pinRows);
 for(const reason of data.audit.problems)items.push({name:'接線',reason});
 const notes=issues.filter(i=>!i.linked&&i.kind!=='missing'&&!modules.get(i.name)?.unknownModule);
 data.partial={items,notes,hasGuess:ends.some(e=>e.inferred)};
 return data;
}
// Add the warning in the same coordinate system as the exported drawing.
// This keeps the interaction hit boxes identical to a regular architecture.
function decorate(data,out){
 const {notes,hasGuess}=data.partial,v=out.scene.viewBox;
 const labels=notes.slice(0,4);
 const x=v.x,y=v.y-41,width=Math.max(700,v.width),height=v.height+45+labels.length*39+(notes.length>4?34:0);
 const ink=(dx,dy,t,size=15,color='#344c60')=>'<text x="'+(x+dx)+'" y="'+(y+dy)+'" font-size="'+size+'" fill="'+color+'" font-weight="600">'+esc(t)+'</text>';
 const rect=(dy,h,fill)=>'<rect x="'+(x+10)+'" y="'+(y+dy)+'" width="'+(width-20)+'" height="'+h+'" rx="3" fill="'+fill+'"/>';
 let extra=rect(4,36,'#fff1d9')+ink(24,28,en()?'Read-only · Partial'+(hasGuess?' · Inferred directions':'')+' · No RTL export':'唯讀 · 部分還原'+(hasGuess?'　方向含推測':'')+'　不可匯出 RTL',17,'#804702');
 const dy=v.height+43;
 labels.forEach((row,i)=>{
   const value=row.reason?.includes(row.name)?notice(row.reason):row.name+' · '+notice(row.reason);
   const limit=Math.max(35,Math.floor((width-58)/15));
   extra+=rect(dy+i*39,34,'#e8edf0')+ink(23,dy+i*39+23,value.length>limit?value.slice(0,limit-1)+'…':value);
 });
 if(notes.length>4)extra+=ink(23,dy+156+21,en()?(notes.length-4)+' more unresolved blocks. Expand the list.':'另有 '+(notes.length-4)+' 個未解析區塊, 請展開核對清單');
 const svg=(out.svg||'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" width="1" height="1"></svg>')
   .replace(/<svg[^>]*>/,tag=>tag.replace(/viewBox="[^"]*"/,'viewBox="'+[x,y,width,height].join(' ')+'"').replace(/width="[^"]*"/,'width="'+width+'"').replace(/height="[^"]*"/,'height="'+height+'"'))
   .replace('</svg>',()=>extra+'</svg>');
 return {...out,svg,width,height,items:data.partial.items,scene:{...out.scene,viewBox:{x,y,width,height}}};
}
function create(candidate){
 const data=model(candidate);
 return decorate(data,flow.draw(data,candidate,{layer:'all',expand:true}));
}
function list(p){
 const {items}=model(p).partial;
 return '<details class="inspect168"><summary>'+(en()?'Unresolved items and pins':'未解析項目與接腳')+' ('+items.length+')</summary>'+items.map(t=>'<div><b>'+esc(t.name)+'</b><br>'+esc(notice(t.reason))+(t.raw?'<pre>'+esc(t.raw)+'</pre>':'')+'</div>').join('')+'</details>';
}
const api={model,create,decorate,list};root.WIUPartialDrawing=api;if(typeof module==='object')module.exports=api;
})(globalThis);
