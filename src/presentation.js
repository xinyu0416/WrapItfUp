/* Pure projections of visible groups and endpoints. Preview state lives only in the dialog. */
(function(root){
'use strict';
const E=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ink='#112f46',teal='#00695f',blue='#365f9c',gray='#486476',line='#c9d8e0';
const fmt=n=>Number(n).toLocaleString('en-US'),font='Segoe UI,Microsoft JhengHei,Arial,sans-serif',mono='Consolas,Microsoft JhengHei,monospace';
let ctx;
function width(v,size,bold,code){
 ctx||=document.createElement('canvas').getContext('2d');ctx.font=(bold?'700 ':'400 ')+size+'px '+(code?mono:font);return ctx.measureText(v).width;
}
function text(x,y,str,size=26,tone=ink,bold=false,room=1400,anchor='start',code=false){
 let v=String(str??''),s=size;
 const w=width(v,s,bold,code);
 if(w>room)s=Math.max(Math.min(size,20),Math.floor(s*room/w));
 if(width(v,s,bold,code)>room){
  let k=Math.min(110,Math.floor(v.length/2));
  while(k>0&&width(v.slice(0,k)+'…'+v.slice(-k),s,bold,code)>room)k--;
  v=k?v.slice(0,k)+'…'+v.slice(-k):'…';
 }
 return '<text x="'+x+'" y="'+y+'" font-family="'+(code?mono:font)+'" font-size="'+s+'" text-anchor="'+anchor+'" font-weight="'+(bold?700:400)+'" fill="'+tone+'">'+E(v)+(v!==String(str)?'<title>'+E(str)+'</title>':'')+'</text>';
}
const mid=(x,y,t,size,c,b,room,code=false)=>text(x,y,t,size,c,b,room,'middle',code);
const rect=(x,y,w,h,fill,stroke='none',rx=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="2"/>';
const arrow=(a,b,y,rev=false)=>{
 const z=rev?a:b,d=rev?1:-1,c=rev?blue:teal;
 return '<path d="M'+(rev?a+12:a)+' '+y+' H'+(rev?b:b-12)+'" stroke="'+c+'" stroke-width="4" '+(rev?'stroke-dasharray="10 6"':'')+'/><path d="M'+z+' '+y+'l'+(d*17)+' -10v20z" fill="'+c+'"/>';
};
function frame(top,kind,title,note,art,footer,num,total){
 return '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900" role="img"><title>'+E(top+' · '+title)+'</title>'+
 rect(0,0,1600,900,'#ffffff')+rect(62,55,7,27,teal)+text(84,78,kind,25,teal,true,740)+text(1538,78,top,25,gray,true,720,'end',true)+
 text(60,144,title,48,ink,true,1470)+text(63,192,note,26,gray,false,1470)+rect(62,222,1476,2,line)+art+
 rect(62,806,1476,2,line)+text(62,854,footer,23,gray,false,1350)+text(1538,854,(num+1)+' / '+total,23,teal,true,120,'end')+'</svg>';
}
const chunk=(a,n)=>Array.from({length:Math.ceil(a.length/n)},(_,i)=>a.slice(i*n,i*n+n));
const signals=(l,id)=>[l.signals.filter(s=>s.duplex||s.from===id).length,l.signals.filter(s=>s.duplex||s.to===id).length];
const linkName=(edge,layers)=>[...edge.types].map(([k,v])=>(layers[k]||k)+'×'+v).join(' / ');
function network(hub,edges){
 const pages=chunk(edges,6);return pages.map(edges=>()=>{
   let L=[],R=[];
   for(const e of edges)(e.out>e.in?R:L).push(e);
   while(L.length>3)R.push(L.pop());while(R.length>3)L.push(R.pop());
   if(!L.length&&R.length>1)L.push(R.pop());if(!R.length&&L.length>1)R.push(L.pop());
   const h=[0,194,348,488][Math.max(L.length,R.length)];
   let svg=rect(617,514-h/2,366,h,'#e5f5f1','#4c9a90',12)+mid(800,505,hub.name,37,teal,true,334)+mid(800,554,hub.detail,25,ink,false,330);
   for(const [i,list] of [L,R].entries())for(const [j,e] of list.entries()){
     const y=514+(j-(list.length-1)/2)*(list.length===3?188:274),x=i?1230:62,m=i?1106.5:493.5;
     const a=i?983:370,b=i?1230:617,f=i?e.out:e.in,r=i?e.in:e.out;
     svg+=rect(x,y-65,308,130,'#f5f8fb','#9cb2c4',10)+mid(x+154,y-5,e.name,30,ink,true,282)+mid(x+154,y+33,e.detail,23,gray,false,284);
     svg+=mid(m,y-29,e.label,24,ink,true,233,true);
     if(f)svg+=arrow(a,b,y+(r?-6:0));if(r)svg+=arrow(a,b,y+(f?9:0),true);
     svg+=mid(m,y+47,e.count||[f?'→ '+fmt(f):'',r?'← '+fmt(r):''].filter(Boolean).join('    ')+' 路徑',22,gray,false,229)
   }
   return svg;
 });
}
function listing(rows){
 const pages=chunk(rows,7).map(list=>()=>list.map(([a,b,c],i)=>{
  const y=245+i*78;
  return rect(62,y,1476,77,i%2?'#fff':'#f2f6f8')+text(84,y+49,a,25,ink,true,592,'start',true)+text(706,y+49,b,25,gray,false,510,'start',true)+text(1512,y+49,c,23,teal,true,266,'end')
 }).join(''));
 pages.rows=rows;return pages;
}
function pairDiagram(a,b,e,external){
 const node=(n,x)=>{
   const io=external(n),w=443;
   return rect(x,323,w,260,'#f3f8fa','#92aebe',12)+rect(x+28,356,46,5,teal)+text(x+28,430,n.name,32,ink,true,w-56,'start',true)+text(x+28,481,'Module  /  '+n.module,25,gray,false,w-56)+
   text(x+28,546,role(n),22,teal,true,w-56)+text(x+28,663,'Top I/O',25,gray,true,w-56)+text(x+28,708,io,23,ink,false,w-45,'start',true)
 };
 const names=[...e.nets],tip=names.length>1?names.length+' nets':'1 net';
 const ports=e.members.length===1?e.members[0]:null;
 const role=n=>{
   if(!ports)return e.forward&&e.reverse?'收發':(n===a)===e.forward?'送出端':'接收端';
   const start=(n===a)===e.forward,p=start?ports.from:ports.to;
   return (e.forward&&e.reverse?'INOUT':start?'Driver':'Load')+'  /  '+p.pin+(p.range||'');
 };
 let svg=node(a,62)+node(b,1095)+mid(800,397,names.length===1?names[0]:tip,34,teal,true,540,true);
 if(e.forward)svg+=arrow(505,1095,450);if(e.reverse)svg+=arrow(505,1095,478,true);
 svg+=mid(800,537,ports?tip:names.slice(0,3).join('  ·  ')+(names.length>3?'  …':''),24,gray,false,548,true);
 return svg;
}
function architecture({project,picture,selection,focus,hidden,download,toast}){
 const scene=picture.scene,top='["top"]';
 const nodes=new Map(project.instances.map(i=>[JSON.stringify(['instance',i.id]),{name:i.name,module:i.module,detail:i.module,edges:[],key:JSON.stringify(['instance',i.id])}]));
 nodes.set(top,{key:top,name:'Top I/O',detail:'對外接腳',edges:[]});
 for(const e of scene.edges)for(const key of new Set([e.a.owner,e.b.owner]))nodes.get(key)?.edges.push(e);
 const options=[...nodes.values()].filter(n=>n.edges.length&&n.key!==top);
 const sel=scene.edges.find(e=>e.key===selection?.key);
 const preferred=options.find(n=>n.key===selection?.key||n.key===focus)||options.find(n=>n.key===sel?.a.owner)||[...options].sort((a,b)=>b.edges.length-a.edges.length)[0];
 const external=n=>n.edges.filter(e=>e.a.owner===top||e.b.owner===top).flatMap(e=>e.members.map(m=>((m.from.top?m.from:m.to).role==='inout'?'I/O  ':m.from.top?'IN  ':'OUT  ')+m.net)).filter((x,i,a)=>a.indexOf(x)===i).join('  ·  ')||'無可見的 Top 連線';
 const get=n=>{
  if(!n)return null;
  const edges=n.edges.filter(e=>e.a.owner!==e.b.owner).map(e=>{
   const right=e.a.owner===n.key,peer=nodes.get(right?e.b.owner:e.a.owner);
   return {...peer,out:right?e.forward:e.reverse,in:right?e.reverse:e.forward,label:e.nets.size===1?[...e.nets][0]:e.nets.size+' nets',count:e.nets.size===1?'1 net':e.nets.size<=2?[...e.nets].join(' · '):e.members.length+' 條端點路徑'}
  });
  const pairs=scene.edges.filter(e=>e.a.owner!==top&&e.b.owner!==top&&e.a.owner!==e.b.owner);
  const simple=options.length===2&&pairs.length===1&&scene.edges.every(e=>e.a.owner!==e.b.owner),e=pairs[0];
  const pages=simple?[()=>pairDiagram(nodes.get(e.a.owner),nodes.get(e.b.owner),e,external)]:network(n,edges);
  const paths=(simple?scene.edges:n.edges).flatMap(e=>e.members.map(m=>[m.from.instanceName+'.'+m.from.pin+(m.from.range||''),m.to.instanceName+'.'+m.to.pin+(m.to.range||''),m.net]));
  const title=simple?nodes.get(e.a.owner).name+(e.reverse?(e.forward?' ↔ ':' ← '):' → ')+nodes.get(e.b.owner).name:n.name+' 的直接連線';
  return {simple,pages:pages.length?pages:listing(paths),title,note:simple?'箭頭依接腳方向繪製, 兩側列出各自的 Top I/O':'只顯示與中心實例直接相連的實例與 Top I/O',footer:(hidden?'套用 Group 篩選  ·  ':'')+'net 按線名計數, 同名的多個接收端在明細中分列',detail:listing(paths),detailNote:'依序列出送出接腳、接收接腳與 net 名稱. 雙向接腳以索引順序列出.'};
 };
 open({top:project.top,kind:'架構圖   /   實例互連',options,preferred,get,download,toast});
}


function system({data,state,group,editable,selected,link,layers,host}){
 const top=data.project.top,opt={top,download:host.download,toast:host.toast};
 const paths=(ls)=>ls.flatMap(l=>l.signals.map(s=>[data.byId.get(s.from).name+'.'+s.src+(s.srcRange||''),data.byId.get(s.to).name+'.'+s.dst+(s.dstRange||''),s.name]));
 if(state.page==='system'){
  const model=root.WIUSystemTopology.summarize(data,state.layers),options=[...model.nodes.values()].filter(n=>n.edges.length);
  const get=n=>{
   if(!n)return null;
   const describe=node=>node.id==='t'?'對外接腳':node.id.startsWith('i')?node.rows[0].module:node.rows.length+' 顆實例';
   const edges=n.edges.map(e=>{
    const right=e.a===n.id,other=model.nodes.get(right?e.b:e.a);
    return {name:other.name,detail:describe(other),label:linkName(e,layers),out:right?e.forward:e.reverse,in:right?e.reverse:e.forward};
   });
   const ls=n.edges.flatMap(e=>e.links);
   const title=n.name+' 與 '+edges.length+' 個直接相連的對端';
   const active=[...new Set(data.links.links.map(l=>l.layer))].filter(k=>state.layers.includes(k));
   return {pages:network({name:n.name,detail:describe(n)},edges),title,note:'× 表示介面組數. 箭頭指向接收端, 每個接收接腳各計一條路徑.',
    footer:(data.rows.some(r=>r.suggestion)?'含名稱推測分組  ·  ':'')+'只列中心對端  /  '+active.map(k=>layers[k]||k).join('  ·  '),
    detail:listing(paths(ls)),detailNote:'依序列出來源接腳、接收接腳與訊號名稱. 雙向接腳以索引順序列出.'};
  };
  return open({...opt,kind:'系統互連   /   功能群組',get,options,preferred:options.find(x=>x.id===state.hub)||model.best||options[0]});
 }
 if(state.page==='links'){
   const ls=selected.edges.filter(l=>state.layers.includes(l.layer));
   const options=ls.map(l=>({name:l.name+' · '+data.byId.get(l.a===selected.id?l.b:l.a).name,l}));
   const get=choice=>{
    if(!choice)return null;
    const l=choice.l,peer=data.byId.get(l.a===selected.id?l.b:l.a);
    const [out,inc]=signals(l,selected.id);
    const shown=l===link&&state.channel?l.signals.filter(s=>s.channel===state.channel):l.signals;
    const sig=l===link?shown.find(s=>JSON.stringify([s.from,s.src,s.srcRange,s.to,s.dst,s.dstRange,s.name])===state.sigKey)||shown[0]:shown[0];
    if(!sig)return null;
    const a=data.byId.get(sig.from),b=data.byId.get(sig.to);
    const port=(x,r,name,h)=>rect(x,346,555,260,'#f0f6f8','#acc3cd',10)+text(x+27,400,h,23,teal,true,500)+text(x+27,474,r.name,34,ink,true,500,'start',true)+text(x+27,538,name,28,gray,true,500,'start',true);
    const hero=()=>port(62,a,sig.src+sig.srcRange,sig.duplex?'雙向端 A':'Driver')+port(983,b,sig.dst+sig.dstRange,sig.duplex?'雙向端 B':'Load')+arrow(617,983,481)+(sig.duplex?arrow(617,983,504,true):'')+mid(800,443,sig.width?sig.width+' bit':'位寬未定',28,ink,true,320)+mid(800,711,sig.name,36,teal,true,1430,true);
    return {pages:[hero],title:sig.name,note:l.protocol+'   /   '+l.name+'    ·    整組介面相對 '+selected.name+' 送出 '+out+' 條、接收 '+inc+' 條路徑',footer:'顯示本次訊號的兩端接腳與位元範圍  ·  介面類型依名稱與接腳推測',detail:listing(paths([{signals:shown}])),detailNote:'來源接腳、接收接腳與訊號名稱  ·  '+(state.channel&&l===link?'通道 '+state.channel:'全部通道')};
   };
   return open({...opt,kind:'介面追線   /   訊號兩端',get,options,preferred:options.find(x=>x.l===link)||options[0]});
 }
 if(state.page==='map'){
  const dim={paths:'功能分組',domains:'時脈域',partitions:'APR 分區'}[state.dim],rows=[...group.kids.values()].map(k=>[k.name,k.kids.size?k.kids.size+' 個下層群組':'直接成員',k.members.length+' 顆實例']);
  const covered=new Set([...group.kids.values()].flatMap(k=>k.members));
  const members=group.members.map(r=>[r.name,r.module,r[state.dim]||'未分組']);
  for(const [i,r] of group.members.entries())if(!covered.has(r))rows.push(members[i]);
  return open({...opt,kind:'分組階層   /   '+dim,get:()=>({pages:listing(rows),title:group.path||top,note:group.members.length+' 顆實例  ·  依'+dim+'彙整, 此處只表示成員歸屬',footer:state.dim==='paths'&&group.members.some(r=>r.suggestion)?'包含依名稱推測的分組  ·  實際例化關係請見 RTL 結構':'群組成員歸屬  ·  實際例化關係請見 RTL 結構',detail:listing(members),detailNote:'實例名稱、模組定義與分組路徑'})});
 }
 const rows=[];
 if(editable){
  const H=root.WIUHierarchy;
  const walk=(scope,depth,parent,stack)=>{for(const i of scope.instances){
   const m=H.definition(editable.project,i),body=m&&H.body(editable.project,m.id);
   rows.push([i.name,i.module,parent]);if(body&&depth<60&&!stack.has(body))walk(body,depth+1,parent+'.'+i.name,new Set([...stack,body]));
  }};walk(editable.project,0,top,new Set([editable.project]));
 }else{
  const scan=data.scan||root.WIUSystemHierarchy.scan(data.project);
  const walk=(list,parent)=>{for(const item of list){rows.push([item.name,item.module,parent]);if(item.children)walk(item.children,parent+'.'+item.name)}};
  for(const r of data.rows){rows.push([r.name,r.module,top]);walk(scan.children[r.id]||[],top+'.'+r.name)}
 }
 return open({...opt,kind:'RTL 結構   /   例化關係',get:()=>({pages:listing(rows),title:top+' 的例化結構',note:'依序列出實例、模組定義與上層. 每列表示一筆例化關係.',footer:editable?'依工作簿已有的子圖列出':'依已匯入的明確例化宣告列出, 未執行 RTL elaboration'})});
}
async function raster(svg,slide){
 const im=new Image(),src=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
 try{im.src=src;await im.decode();
 const k=slide?2:Math.min(2,8192/im.naturalWidth,8192/im.naturalHeight,Math.sqrt(16000000/(im.naturalWidth*im.naturalHeight)));
 const c=document.createElement('canvas');c.width=Math.ceil(im.naturalWidth*k);c.height=Math.ceil(im.naturalHeight*k);
 const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height);
 return await new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(Error('PNG 編碼失敗')),'image/png'));
 }finally{URL.revokeObjectURL(src)}
}
async function png(svg,name,download,toast,slide=false){
 try{const file=await raster(svg,slide);download(name,new Uint8Array(await file.arrayBuffer()),'image/png');return true}
 catch(e){toast('PNG 產生失敗, 請改用 SVG. '+e.message);return false}
}
// The source is the same standalone graphic generated for the canvas export.
// Preserve its viewBox (including non-zero origins). Only the paper changes.
function drawingPaper(source,top){
 const doc=new DOMParser().parseFromString(source,'image/svg+xml'),svg=doc.documentElement;
 if(svg.localName!=='svg'||doc.querySelector('parsererror'))throw Error('SVG');
 let box=svg.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
 if(!box)box=[0,0,parseFloat(svg.getAttribute('width')),parseFloat(svg.getAttribute('height'))];
 const [x,y,w,h]=box;
 if(box.length!==4||!box.every(Number.isFinite)||w<=0||h<=0)throw Error('viewBox');
 // Leave the paths, jumps, text, active layer visibility and manual placement intact.
 // Suppress transient handles and hit targets when a live canvas was serialized.
 for(const el of svg.querySelectorAll('[data-arch-resize],[data-arch-junction],[data-editor-only],[data-sys="fold"],script,foreignObject'))el.remove();
 // Older hierarchy canvases include navigation glyphs in the graphic itself.
 // Restrict removal to their UI slots rather than matching engineering names.
 for(const el of svg.querySelectorAll('[data-sys="root-open"] > text:last-child,[data-sys="scope"] > text:last-child')){
  const hint=el.textContent.trim();
  if(['進入階層 ›','焦點','›'].includes(hint))el.remove();
  else if(/^\d+ 顆實例 · 進入階層 ›$/.test(hint))el.textContent=hint.split(' · ')[0];
 }
 for(const el of svg.querySelectorAll('[tabindex],[role="button"],[data-sys],[data-arch-node],[data-arch-edge],[data-arch-port],[data-arch-label]')){
  for(const a of ['tabindex','role','data-sys','data-key','data-arch-node','data-arch-edge','data-arch-port','data-arch-label','data-arch-contact'])el.removeAttribute(a);
  el.style.removeProperty('cursor');
 }
 for(const prop of ['zoom','width','height','max-width','max-height','min-width','min-height','transform','cursor'])svg.style.removeProperty(prop);
 svg.classList.remove('sys-art');
 svg.setAttribute('width','1600');svg.setAttribute('height','900');
 svg.setAttribute('viewBox',box.join(' '));svg.setAttribute('preserveAspectRatio','xMidYMid meet');
 svg.setAttribute('role','img');
 if(!svg.hasAttribute('aria-label'))svg.setAttribute('aria-label',top);
 const paperWidth=Math.max(w,h*16/9),paperHeight=paperWidth*9/16;
 const white=doc.createElementNS('http://www.w3.org/2000/svg','rect');
 for(const [k,v] of Object.entries({x:x+(w-paperWidth)/2-1,y:y+(h-paperHeight)/2-1,width:paperWidth+2,height:paperHeight+2,fill:'#fff',stroke:'none'}))white.setAttribute(k,v);
 svg.prepend(white);
 return new XMLSerializer().serializeToString(svg);
}
function openDrawing(source,title,{download,toast=()=>{},kind='架構圖',analysis,en=document.documentElement.lang==='en'}={}){
 let drawing;
 try{drawing=drawingPaper(source,String(title))}catch{
  toast(en?'No valid drawing to present. Check the visible layers.':'找不到可預覽的圖面, 請確認目前的圖層.');
  return;
 }
 const opt={top:String(title),kind,download,toast,drawing,analysis,en};
 return open(opt);
}
function open(config){
 const {top,kind,options=[],preferred,get,download,toast,drawing,analysis,en}=config;
 if(document.querySelector('.wiu-deck'))return;
 const t=(zh,english)=>en?english:zh;
 let current=drawing?{simple:true,pages:[()=>drawing]}:get(preferred),num=0,details=false,svg,full=false;
 if(!current?.pages?.length){toast('沒有符合目前篩選的直接連線或成員, 請先調整範圍。');return}
 const prev=document.activeElement,d=document.createElement('dialog'),q=k=>d.querySelector('[data-deck="'+k+'"]');
 const button=(k,t)=>'<button type="button" data-deck="'+k+'">'+t+'</button>';
 d.className='wiu-deck';d.setAttribute('aria-label','簡報預覽');
 d.innerHTML='<header><strong>簡報預覽</strong><span>16:9</span>'+(!current.simple&&options.length>1?'<select data-deck="choice" aria-label="選取講解對象">'+options.map((n,i)=>'<option value="'+i+'" '+(n===preferred?'selected':'')+'>'+E(n.name)+'</option>').join('')+'</select>':'')+'<input data-deck="filter" type="search" placeholder="搜尋實例、接腳或 net" aria-label="搜尋明細" hidden>'+button('detail','明細')+button('only','只看圖')+button('close','關閉')+'</header><div class="slide-canvas" data-deck="page"></div><footer>'+button('prev','上一頁')+'<output data-deck="index"></output>'+button('next','下一頁')+'<span role="status" data-deck="info"></span>'+button('svg','SVG')+button('png','PNG')+button('copy','複製圖片')+'</footer>';
 let nextDeck;
 if(drawing){
  d.classList.add('drawing-preview');
  d.setAttribute('aria-label',t('簡報預覽','Slide preview'));
  d.querySelector('strong').textContent=t('目前圖面','Current drawing');
  const name=document.createElement('span');name.className='deck-name';name.title=top;name.textContent=top;
  q('filter').before(name);
  for(const k of ['next','prev','index'])q(k).hidden=true;
  q('only').textContent=t('只看圖','Image only');q('only').title=t('按 Esc 或點圖面返回','Click the image or press Esc to return');
  q('close').textContent=t('關閉','Close');q('copy').textContent=t('複製圖片','Copy image');
  if(analysis)q('detail').insertAdjacentHTML('beforebegin',button('analysis',t('連線分析','Connection analysis')));
 }
 document.body.append(d);
 const render=()=>{
  const source=details?current.detail:current.pages,filter=q('filter');
  filter.hidden=!source.rows||source.rows.length<=7;
  const query=filter.hidden?'':filter.value.trim().toLowerCase();
  const pages=query?listing(source.rows.filter(row=>row.some(v=>String(v).toLowerCase().includes(query)))):source;
  const empty=!pages.length;
  for(const cmd of ['png','svg','copy','only'])q(cmd).disabled=empty;
  if(empty){
   q('page').innerHTML='<div class="deck-empty">查無相符的實例、接腳或訊號. 請修改搜尋字詞.</div>';
   q('index').textContent='0 / 0';q('prev').disabled=q('next').disabled=true;q('info').textContent='查無資料';return;
  }
  svg=drawing||frame(top,kind+(query?'  ·  已篩選 '+pages.rows.length+' 筆':''),details?current.title+'  /  明細':current.title,details?current.detailNote:current.note,pages[num](),current.footer,num,pages.length);
  q('page').innerHTML=svg;q('index').textContent=(num+1)+' / '+pages.length;q('prev').disabled=!num;q('next').disabled=num===pages.length-1;
  q('detail').hidden=!current.detail?.length;q('detail').textContent=details?'回主圖':'明細';
  q('info').textContent=!drawing&&svg.indexOf('<title>',svg.indexOf('<title>')+1)>0?'長名稱已縮寫, 請核對完整名稱':'PNG  3200 × 1800';
 };
 const clean=()=>{full=!full;d.classList.toggle('deck-only',full);if(full)d.focus()};
 d.addEventListener('cancel',e=>{if(full){e.preventDefault();clean()}});
 d.addEventListener('close',()=>{d.remove();prev?.focus({preventScroll:true});nextDeck?.()},{once:true});
 let choiceIndex=q('choice')?.selectedIndex;
 q('filter').addEventListener('input',()=>{num=0;render()});
 d.addEventListener('change',e=>{if(e.target===q('choice')){const next=get(options[Number(e.target.value)]);if(!next?.pages?.length){q('info').textContent='此項目沒有可見路徑';e.target.selectedIndex=choiceIndex;return}choiceIndex=e.target.selectedIndex;current=next;q('filter').value='';details=false;num=0;render()}});
 d.addEventListener('keydown',e=>{e.stopPropagation();if(e.isComposing||e.target.matches('select,input'))return;if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();q(e.key==='ArrowLeft'?'prev':'next').click()}});
 d.addEventListener('click',async e=>{
  if(full&&!['next','prev'].includes(e.target.dataset?.deck)){clean();return}
  const k=e.target.closest('[data-deck]')?.dataset.deck,base=top.replace(/[^\w.-]/g,'_')+'-'+({'架構圖':'instances','系統互連':'system','介面追線':'trace','分組階層':'groups','RTL 結構':'rtl'}[kind.split('   /')[0]]||'slide')+'-'+(q('choice')?.selectedIndex+1||1)+(details?'-detail':'')+(!q('filter').hidden&&q('filter').value.trim()?'-filtered':'')+'-'+(num+1);
  if(k==='close')d.close();
  if(k==='analysis'){
   nextDeck=()=>{
    analysis();
    const other=document.querySelector('.wiu-deck[open]');
    if(!other){open(config);return}
    other.querySelector('strong').insertAdjacentHTML('afterend',button('return',t('返回圖面','Back to drawing')));
    other.querySelector('[data-deck="return"]').addEventListener('click',()=>{
     other.addEventListener('close',()=>open(config),{once:true});other.close();
    });
   };
   d.close();return;
  }
  if(k==='only')clean();
  if(k==='prev'||k==='next'){num+=k==='prev'?-1:1;render()}
  if(k==='detail'){details=!details;q('filter').value='';num=0;render()}
  const name=drawing?base+'-drawing':base;
  if(k==='svg')download(name+'.svg',svg,'image/svg+xml;charset=utf-8');
  if(k==='png')await png(svg,name+'.png',download,t=>q('info').textContent=t,true);
  if(k==='copy'){
    q('info').classList.remove('deck-small-type');
    try{if(!navigator.clipboard?.write||!root.ClipboardItem)throw Error();
     await navigator.clipboard.write([new ClipboardItem({'image/png':raster(svg,true)})]);q('info').textContent=t('已複製, 可貼到投影片','Image copied');
    }catch{q('info').textContent=t('未能複製, 請下載 PNG','Could not copy. Download PNG instead.')}
  }
 });
 render();d.showModal();
 if(drawing){
  // Measure on the 1600 px paper, independent of editor zoom or screen size.
  // A warning belongs to the dialog, never in the exported image.
  const page=q('page'),scale=1600/page.getBoundingClientRect().width;
  for(const label of page.querySelectorAll('text')){
   const ctm=label.getScreenCTM();
   if(!ctm||!label.textContent.trim())continue;
   const size=Math.hypot(ctm.c,ctm.d)*scale*parseFloat(getComputedStyle(label).fontSize);
   if(size>0&&size<13.95&&label.getBoundingClientRect().height){
    q('info').textContent=t('投影字級偏小, 建議先聚焦局部或篩選介面','Small text. Focus on a block or filter interfaces first.');
    q('info').classList.add('deck-small-type');
    break;
   }
  }
 }
}
async function copyDrawing(source,title,toast=()=>{}){
 const en=document.documentElement.lang==='en';
 try{
   if(!navigator.clipboard?.write||!root.ClipboardItem)throw Error('Clipboard');
   const paper=drawingPaper(source,title);
   await navigator.clipboard.write([new ClipboardItem({'image/png':raster(paper,true)})]);
   toast(en?'Image copied. Paste it into your slides.':'已複製圖面, 可直接貼到投影片.');
 }catch{toast(en?'Clipboard unavailable. Download PNG instead.':'瀏覽器不允許複製圖片, 請改用 PNG 下載.');}
}
root.WIUSlides={architecture,system,raster,png,openDrawing,copyDrawing};
})(globalThis);

