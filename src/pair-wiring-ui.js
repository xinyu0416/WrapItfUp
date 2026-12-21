
/* A two-owner view. The only electrical writers are the shared project host's
 * connection planner, connection settings and wire rename transactions. */
(function(root){'use strict';
 const dep=(key,file)=>root[key]||(typeof require==='function'?require('./'+file):null);
 const M=dep('WIUPairWiring','pair-wiring'),G=dep('WIUGraphWiring','graph-wiring'),D=dep('WIUDiagramScene','diagram-scene');
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const role=e=>e.role==='source'?'驅動':e.role==='sink'?'接收':'雙向';
 const size=e=>e.width===null?(e.range||'位寬未解析'):e.width+' bit';
 const opposite=side=>side==='left'?'right':'left',sides=['left','right'];
 const cn=side=>side==='left'?'第一端':'第二端';
 const button=(k,t,extra='')=>`<button type="button" data-pair-action="${k}" ${extra}>${t}</button>`;
 const svgBtn=(k,id,name)=>`role="button" tabindex="0" data-pair-${k}="${esc(id)}" aria-label="${esc(name)}"`;
 const truncate=(s,n)=>{const a=Array.from(String(s||''));return a.length>n?a.slice(0,n-1).join('')+'…':a.join('');};
 const text=(x,y,s,cls='',anchor='start')=>`<text class="${cls}" x="${x}" y="${y}" text-anchor="${anchor}">${esc(s)}</text>`;
 function create(host,options){
  let owner='',saved={},model,index,pair,matched,scene,start='',inspect='',wire='',message='',drawer='',resize,drag;
  const q=s=>host.querySelector(s),qa=s=>[...host.querySelectorAll(s)],state=()=>JSON.parse(JSON.stringify(saved));
  const selected=()=>model?.byKey.get(start||inspect),scope=()=>M.selection(options.getProject(),saved);
  const stash=()=>options.stash?.();
  const resetCamera=()=>{saved.scale=null;saved.x=saved.y=0;};
  let trackedKeys=[];function clear(){start=inspect=wire=message=drawer='';trackedKeys=[];}
  function sync(){
   const p=options.getProject(),next=options.getIndex();
   if(owner!==p.workbook.projectId){owner=p.workbook.projectId;saved={};clear();index=null;}
   if(index!==next){index=next;model=M.create(p,index);clear();}
   if(!saved.left&&!saved.right&&p.instances.length>1){saved.left=p.instances[0].id;saved.right=p.instances[1].id;}
   Object.assign(saved,scope());
   for(const side of sides){
    const k=side+'Filter',v=saved[k];
    if(!v||typeof v!=='object'||Array.isArray(v))saved[k]={};
   }
   // One checkbox controls both columns. Old snapshots could filter just one.
   if(!!saved.leftFilter.unbound!==!!saved.rightFilter.unbound){
    for(const side of sides)delete saved[side+'Filter'].unbound;
   }
   pair=model.between(saved.left,saved.right);
   matched=M.localPins(pair);
   if(!pair.links.length||!matched.hidden||saved.leftFilter.unbound||saved.rightFilter.unbound)saved.linkedOnly=false;
   if(selected()&&![saved.left,saved.right].includes(M.owner(selected())))clear();
  }
  function pick(side,id){
   if(!model.objects.some(o=>o.id===id)||id===saved[opposite(side)])return;
   const unbound=saved[opposite(side)+'Filter'].unbound;
   saved.linkedOnly=false;saved[side]=id;saved[side+'Filter']=unbound?{unbound:true}:{};saved[side+'Scroll']=0;
   clear();resetCamera();renderAll();stash();
  }
  function ownerMenu(side){
   const current=model.objects.find(o=>o.id===saved[side]),label=current?.top?'Top · '+current.name:current?.name;
   return `<details class="pw-owner" data-pair-picker="${side}"><summary aria-label="更換${cn(side)} ${esc(label)}" title="${esc(current?.label)}">${esc(label)}</summary><div>
    <input type="search" data-pair-lookup="${side}" aria-label="搜尋${cn(side)}實例" placeholder="找實例 / 模組名稱" spellcheck="false">
    ${model.objects.map(o=>`<button type="button" data-pair-choice="${esc(o.id)}" data-side="${side}" aria-pressed="${saved[side]===o.id}" ${saved[opposite(side)]===o.id?'disabled':''}>${esc(o.top?'Top · '+o.name:o.name)}<small>${esc(o.top?'最外層接腳':o.module)}</small></button>`).join('')}
    <p hidden>沒有符合的實例</p></div></details>`;
  }
  function filter(side){
   const f=saved[side+'Filter'],groups=[...new Set(pair[side].map(e=>e.group))];
   return `<div class="pw-filters"><input type="search" data-pair-search="${side}" value="${esc(f.query||'')}" aria-label="搜尋${cn(side)}接腳" placeholder="${cn(side)}接腳 / 線名" spellcheck="false">${groups.length>1||f.group?`<select data-pair-group="${side}" aria-label="${cn(side)} Group"><option value="">所有群組</option>${groups.map(g=>`<option value="${esc(g)}" ${f.group===g?'selected':''}>${esc(g)}</option>`).join('')}</select>`:''}</div>`;
  }
  function rows(side){
   const f=saved[side+'Filter'];
   const items=f.unbound&&saved[side]===M.TOP?pair[side].filter(e=>{const st=pair.stats(e);return !st.local.length&&!st.external.length&&!st.assigned.length;}):pair[side];
   return M.rows(saved.linkedOnly?matched[side]:items,f,null,saved.compare?M.PAGE:256);
  }
  function showPage(side,r){
   const step=(d,s,disabled)=>`<button type="button" data-pair-page-step="${d}" data-side="${side}" aria-label="${cn(side)+s}" ${disabled?'disabled':''}>${d<0?'‹':'›'}</button>`;
   return r.pages>1?`<span class="pw-pagination">${cn(side)}${step(-1,'上一頁',!r.page)}${r.page+1}/${r.pages}${step(1,'下一頁',r.page===r.pages-1)}</span>`:'';
  }
  function status(e){
   const peers=pair.stats(e),off=peers.external.length,filtered=peers.local.filter(r=>!visibleKeys.has(r.other.key)).length;
   if(off||filtered)return [off?'另接 '+off+' 處':'',filtered?'隱藏 '+filtered+' 處':''].filter(Boolean).join(' · ');
   if(peers.local.length)return '';
   return peers.assigned.length?'assign':e.top?'無內部連線':e.expr==null?'未接':e.expr===''?'NC':truncate(e.expr,17);
  }
  function showPin(t){
   const {e,x,y,clock,bits,heading,labelWidth}=t,bar=t.zone<0,left=bar||t.toward<0,dir=left?1:-1,align=left?'start':'end';
   const state=scene.compactLesson&&t.zone===1?(e.expr==null?'未接':e.expr===''?'NC':''):status(e),unbound=!e.top&&e.expr==null;
   const title=e.label+' · '+role(e)+' · '+size(e)+' · '+(e.top?e.net.name:e.expr??'未接')+(state?' · '+state:'');
   const hitWidth=scene.groupReview?Math.floor(labelWidth*1.5):labelWidth;
   const shift=bar?(t.side==='top'?39:-42):0,base=bar?-labelWidth/2:19;
   const titleX=(base+(clock?23:0))*dir;
   const a=e.role==='source'?1:-1,angle=bar?(t.side==='top'?-90:90)+(a<0?180:0):t.toward*a<0?180:0;
   const maxName=Math.max(8,Math.floor((labelWidth-35-(clock?23:0))/9)-bits.length);
   const label=scene.compactLesson?e.pin+(bits?' '+bits:''):truncate(e.pin,maxName)+(bits?'　'+bits:'');
   const clockIcon=clock?`<g transform="translate(${(base+10)*dir-12} ${shift-12})">${D.clockIconSvg(true).replace('<svg ','<svg width="24" height="24" ')}</g>`:'';
   return `<g class="pw-point${unbound?' pw-pending':''}${clock?' pw-clock':''}" data-pair-point="${esc(e.key)}" transform="translate(${x} ${y})">
   <g ${svgBtn('inspect',e.key,'查看 '+e.label)}><title>${esc(title)}</title><rect x="${bar?base:left?17:17-hitWidth}" y="${shift-16}" width="${bar?hitWidth:hitWidth-34}" height="39" class="pw-hit"/>
   ${heading?text(dir*base,shift-15,truncate(heading,Math.floor((labelWidth-27)/12)),'pw-heading',align):''}
   ${clockIcon}${text(titleX,shift+5,label,'pw-label',align)}
   ${state?text(dir*base,shift+21,state,'pw-caption',align):''}</g>
   <g ${svgBtn('pin',e.key,'從 '+e.label+' 的 pad 接線')}><title>${esc(title)}</title><circle class="pw-hit" r="17"/><circle class="pw-ring" r="12"/><circle class="pw-dot" r="7"/><path class="pw-arrow" transform="rotate(${angle})" d="${e.role==='inout'?'M-1-3L-4 0L-1 3M1-3L4 0L1 3':'M-2 -3L2 0L-2 3'}"/></g></g>`;
  }
  function drawing(){
   const blocks=scene.nodes.slice().sort((a,b)=>Number(b.top)-Number(a.top)).map(n=>{
    const {x,y,width,height}=n,ty=n.bar?y+height/2-24:y;
    const title=(n.top?'Top  /  ':'')+n.name;
    const cap=scene.compactLesson?9:Math.floor((width-35)/(scene.groupReview?12:10));
    return `<g class="pw-block ${n.top?'pw-frame':''}" data-pair-block="${esc(n.id)}"><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="6"/>
    <g ${n.top||!options.instance?'':svgBtn('instance',n.id,'實例設定 '+n.name)}><title>${esc(title+' · '+n.description)}</title><rect class="pw-head" x="${x+1}" y="${ty+1}" width="${width-2}" height="47" rx="5"/>
    ${text(x+16,ty+21,truncate(title,cap),'pw-instance')}
    ${text(x+16,ty+39,truncate(n.description,cap),'pw-module')}</g>
    ${!n.pins.length?text(x+width/2,y+height/2+20,'沒有可顯示的接腳','pw-module','middle'):''}</g>`;
   }).join('');
   const labels=[],used=new Set(),trackLabels=new Set();
   const wires=scene.edges.map((edge,i)=>{
    const {link,net,path}=edge,d=path.map(([x,y],k)=>(k?'L':'M')+x+' '+y).join(' ');
    const desc=net+' · '+link.from.label+' → '+link.to.label+(link.alias?' · assign':'');
    const straight=edge.points.find(([x,y,a,b])=>b===y&&Math.abs(a-x)>=115&&!trackLabels.has(y));
    if(straight&&!used.has(net)&&scene.edges.length<130){
     const [x,y,a]=straight,limit=Math.floor((Math.abs(a-x)-36)/8);
     const cross=scene.edges.some(s=>s!==edge&&s.points.some(([k,h,j,v])=>j===k&&Math.min(h,v)<=y+5&&Math.max(h,v)>=y-24&&Math.abs(k-(x+a)/2)<Math.min(limit,net.length)*4+20));
     if(!cross){used.add(net);trackLabels.add(y);labels.push(`<g data-pair-edge="${i}" data-pair-label><title>${esc(desc)}</title>${text((x+a)/2,y-8,truncate(net,limit),'pw-wire-text','middle')}</g>`);}
    }
    // A straight SVG path alone has a zero-height or zero-width focus box.
    const [sx,sy,ex,ey]=edge.points[0]||[];
    const hitBox=edge.points.length===1?`<rect x="${Math.min(sx,ex)-(sx===ex?7:0)}" y="${Math.min(sy,ey)-(sy===ey?7:0)}" width="${Math.abs(sx-ex)||14}" height="${Math.abs(sy-ey)||14}" fill="transparent"/>`:'';
    return `<g ${svgBtn('edge',i,'追蹤 '+desc)}><title>${esc(desc)}</title>${hitBox}<path d="${d}" class="pw-wire-hit"/><path d="${d}" stroke-width="${edge.weight}" class="pw-wire" marker-end="url(#pw-arrow)" ${link.duplex?'marker-start="url(#pw-arrow)"':''}/></g>`;
   }).join('');
   const marks=scene.marks.filter(m=>m.kind==='junction').map(m=>`<circle cx="${m.x}" cy="${m.y}" r="3.6" fill="#127a72"/>`).join('');
   return `<div class="pw-view" data-pair-view tabindex="0" aria-label="雙端接線圖"><svg class="pw-scene${scene.compactLesson?" pw-small":scene.groupReview?" pw-group-review":""}" role="group" aria-label="雙端方塊與接腳" viewBox="0 0 ${scene.width} ${scene.height}" width="${scene.width}" height="${scene.height}" xmlns="http://www.w3.org/2000/svg"><defs><marker id="pw-arrow" viewBox="0 0 10 10" refX="17" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto-start-reverse" overflow="visible"><path d="M0 0L10 5L0 10Z" fill="#137b75"/></marker></defs>
    ${blocks}${wires}${marks}${labels.join('')}${[...scene.at.values()].map(showPin).join('')}</svg></div>`;
  }


  let visibleKeys=new Set();
  function compare(side,r){
   const content=r.items.map(e=>{
    const binding=e.top?e.net.name:e.expr;
    return `<div class="pw-item" data-pair-point="${esc(e.key)}">
      <button type="button" data-pair-inspect="${esc(e.key)}"><small>${esc(e.group)}  /  ${role(e)} · ${esc(size(e))}</small><b>${esc(e.pin)}</b>
      <small>${esc(binding||'')}　${esc(status(e)||'已接')}</small></button>
      <button type="button" data-pair-pin="${esc(e.key)}" aria-label="從 ${esc(e.label)} 的 pad 接線">接線</button></div>`;
   }).join('');
   return `<div class="pw-column" data-pair-scroll="${side}">${content||'<p>沒有符合的接腳</p>'}</div>`;
  }
function compactLesson(scene){
  const p=options.getProject();
  if(!scene||p.workbook?.example!=='first-wire'||saved.left!=='tx'||saved.right!=='rx'||filtered()||!root.matchMedia?.('(max-width: 780px)').matches)return;
  const [left,right]=scene.nodes;
  if(left.bar||right.bar||left.name.length>9||right.name.length>9||scene.at.size!==10)return;
  const keys=['tx::data','tx::valid','tx::ready','tx::clk','tx::enable','rx::data','rx::valid','rx::ready','rx::clk','rx::done'];
  if(!keys.every(k=>scene.at.has(k))||scene.edges.some(e=>!['data','valid','ready'].some(f=>[e.source,e.target].includes('tx::'+f)&&[e.source,e.target].includes('rx::'+f))))return;
  if(keys.some((k,i)=>{const a=scene.at.get(k);return a.zone!==(i%5<3?1:i<5?0:2)||a.row!==(i%5<3?i%5:i%5-3)}))return;
  Object.assign(scene,{width:390,height:400,marks:[],compactLesson:true});
  Object.assign(left,{x:23,y:12,width:100,height:376});
  Object.assign(right,{x:267,y:12,width:100,height:376});
  keys.forEach((k,i)=>{
    const a=scene.at.get(k),stream=i%5<3;
    a.x=i<5?(stream?123:23):(stream?267:367);
    a.y=[101,163,225,293,353][i%5];a.labelWidth=112;
  });
  for(const e of scene.edges){
    const a=scene.at.get(e.source),b=scene.at.get(e.target);
    e.path=[[a.x,a.y],[b.x,b.y]];e.points=[[a.x,a.y,b.x,b.y]];
  }
}
function lessonToolbar(){
  const p=options.getProject(),done=root.WIUFirstWire?.completed(p);
  if(!done||![saved.left,saved.right].includes('tx')||![saved.left,saved.right].includes('rx'))return '';
  return '<div class="wiu-lesson-next"><span role="status">已接好 <code>'+esc(done.net)+'</code></span><button data-action="guide-rtl">看產生的 RTL</button><button data-action="guide-own">匯入自己的 RTL</button></div>';
}
  function surface(){
   const left=rows('left'),right=rows('right');
   visibleKeys=new Set([...left.items,...right.items].map(e=>e.key));
   scene=saved.compare?null:M.diagram(options.getProject(),pair,saved,{left:left.items,right:right.items});
   compactLesson(scene);
   return `<div class="pw-pages">${showPage('left',left)+showPage('right',right)}</div>${scene?drawing():`<div class="pw-compare">${compare('left',left)+compare('right',right)}</div>`}`;
  }
  function endpointChoice(e){
   const outside=![saved.left,saved.right].includes(M.owner(e));
   return e.assign?`<p>assign · ${esc(e.label)}</p>`:`<button type="button" data-pair-reveal="${esc(e.key)}">${esc(e.instanceName+' / '+e.group+' / '+e.pin)}<small>${outside?'畫外 · 換端查看':'定位'}</small></button>`;
  }
  function filtered(){return sides.some(side=>{const f=saved[side+'Filter'];return f&&(f.query||f.group||f.unbound);});}
  function linkedLabel(){
   if(!saved.linkedOnly)return '只看互連';
   const extra=!filtered()?matched.hidden:sides.reduce((n,side)=>{
    const f=saved[side+'Filter'];
    return n+M.rows(pair[side],f).total-M.rows(matched[side],f).total;
   },0);
   return '顯示其他接腳 ('+extra+')';
  }
  function info(){
   const e=selected(),n=wire?index.net(wire):null,controls=[];
   let hint='',content='';
   if(n){
    hint=wire+(n.net?.range||'');
    for(const [k,label] of [['drivers','Driver'],['loads','Load'],['bidirectional','雙向']]){
     if(k==='bidirectional'&&!n[k].length)continue;
     controls.push(button(k,label+' '+n[k].length));
     if(drawer===k)content=n[k].map(endpointChoice).join('')||'<p>尚無端點</p>';
    }
    if(options.canTrace?.())controls.push(button('trace-path','跨層追線'));
    if(n.net?.direction==='wire'&&options.renameNet){
     controls.push(`<input aria-label="內部線名稱" data-pair-name spellcheck="false" value="${esc(wire)}">`+button('rename','改名'));
    }
   }else if(e){
    hint=e.label+' · '+role(e)+' · '+size(e)+(start?'　點另一端接線':'');
    const st=pair.stats(e),all=[...st.local,...st.external];
    if(!start)controls.push(button('start','從這裡接'));
    controls.push(button('peers','端點 '+(all.length+st.assigned.length)));
    if(drawer==='peers')content=all.map(r=>endpointChoice(r.other)).join('')+st.assigned.map(endpointChoice).join('')||`<p>${esc(e.expr===''?'刻意不接 NC':e.expr||'沒有直接對端')}</p>`;
    if(!e.top)controls.push(button('settings','接線設定'));
   }else{
    hint=scene?`已顯示 ${scene.edges.length} / ${pair.links.length} 條連線　點兩個接腳圓點接線，點線追蹤`:'點名稱查看端點，按「接線」選起點與終點';
    if(scene&&!filtered()&&saved.left==='tx'&&saved.right==='rx'){
     hint=root.WIUFirstWire?.hint(options.getProject())||hint;
     if(scene.compactLesson)hint=root.WIUFirstWire.completed(options.getProject())?'點線可查看兩端':'依序點兩端 data 的圓點';
    }
    if(filtered())controls.push(button('reset','清除篩選'));
    if(scene?.dense)hint+='　·　密集圖未檢查跳線';
    else if(scene?.summary.overlaps||scene?.summary.unresolved)hint+='　·　局部線道擁擠，可用篩選查看';
   }
   if(e||wire)controls.push(button('cancel','取消'));
   if(scene)controls.push(button('minus','−','aria-label="縮小"'),'<span data-pair-ratio></span>',button('plus','＋','aria-label="放大"'),button('fit','完整圖'));
   return `<div class="pw-status"><span role="status" title="${esc(message||hint)}">${esc(message||hint)}</span>${controls.join('')}</div>${content?`<section class="pw-peers"><div>${esc(hint)}${button('close','×','aria-label="關閉端點"')}</div>${content}</section>`:''}`;
  }
  function render(){
   sync();
   const nav=options.navigation?.()||'';
   if(!saved.right)return nav+'<section class="r145-pair" aria-label="雙端接線"><p>先加入至少一個 instance，就能使用兩端接線。</p><button data-action="graph-add">＋ 加入實例</button></section>';
   const filters=saved.searchOpen||filtered();
   return `<section class="r145-pair" aria-label="雙端接線"><div class="pw-toolbar">${nav}${ownerMenu('left')}${button('swap','⇄','aria-label="交換兩端" title="交換兩端"')}${ownerMenu('right')}${options.getProject().instances.length===2&&!root.WIUFirstWire?.hint(options.getProject())&&[...model.byKey.values()].some(e=>!e.top&&e.expr==null)?'<button type="button" data-action="suggest" title="核對同名接腳與時脈域">同名建議</button>':''}
    ${pair.links.length&&matched.hidden?button('linked',linkedLabel(),`class="r155-pins" aria-pressed="${!!saved.linkedOnly}" title="${saved.linkedOnly?'展開兩端的其餘接腳，保留搜尋與群組條件':'只列出彼此互連的接腳，保留搜尋與群組條件'}"`):''}
    ${button('search','篩選',`aria-expanded="${!!filters}"`)}${button('compare',saved.compare?'返回方塊':'清單比對',`aria-pressed="${!!saved.compare}"`)}</div>
    <div class="pw-search" ${filters?'':'hidden'}>${filter('left')+filter('right')}<label><input type="checkbox" data-pair-unbound ${saved.leftFilter.unbound?'checked':''}>只看未接</label>${button('reset','清除')}</div>
    <div class="pw-surface">${surface()}</div><div data-pair-status>${info()}</div>${lessonToolbar()}</section>`;
  }
  function setZoom(k,point){
   const v=q('[data-pair-view]'),svg=q('.pw-scene');if(!v||!scene||!svg)return;
   const auto=scene.compactLesson?Math.min(1.4,(v.clientWidth-4)/scene.width):Math.max(.72,Math.min(1.28,(v.clientWidth-24)/scene.width,(v.clientHeight-24)/Math.min(scene.height,650)));
   const fit=Math.min((v.clientWidth-18)/scene.width,(v.clientHeight-18)/scene.height,1.6);
   const z=k==='fit'?Math.max(.05,fit):k?Math.max(.05,Math.min(3,Number(k)||1)):
    scene.groupReview&&fit>=.52?Math.min(auto,fit):auto;
   const rect=svg.getBoundingClientRect(),anchor=v.getBoundingClientRect(),cx=point?.clientX??anchor.x+v.clientWidth/2,cy=point?.clientY??anchor.y+v.clientHeight/2;
   const x=(cx-rect.x)/rect.width,y=(cy-rect.y)/rect.height;
   svg.style.width=scene.width*z+'px';svg.style.height=scene.height*z+'px';
   if(k){saved.scale=z;const next=svg.getBoundingClientRect();v.scrollBy(next.x+x*next.width-cx,next.y+y*next.height-cy);}
   else v.scrollTo(Number(saved.x)||0,Number(saved.y)||0);
   if(q('[data-pair-ratio]'))q('[data-pair-ratio]').textContent=Math.round(z*100)+'%';
  }
  function update(){
   const box=q('[data-pair-status]');if(!box)return;
   box.innerHTML=info();
   const a=selected();
   for(const t of qa('[data-pair-point]')){
    const e=model.byKey.get(t.dataset.pairPoint),other=start&&a&&e&&M.owner(a)!==M.owner(e);
    t.classList.toggle('is-current',e===a);
    t.classList.toggle('is-good',!!other&&!G.compatibility(a,e));
    t.classList.toggle('is-bad',!!other&&!!G.compatibility(a,e));
   }
   for(const g of qa('[data-pair-edge]')){
    const edge=scene?.edges[g.dataset.pairEdge];
    const current=!!edge&&(wire===edge.net||a&&[edge.source,edge.target].includes(a.key));
    g.classList.toggle('is-active',!!current);
    g.classList.toggle('is-muted',!!(a||wire)&&!current);
   }
   const ratio=q('[data-pair-ratio]');if(ratio&&scene)ratio.textContent=Math.round(q('.pw-scene').getBoundingClientRect().width/scene.width*100)+'%';
  }
  function afterRender(){
   resize?.disconnect();const v=q('[data-pair-view]');
   if(v){
    setZoom(saved.scale);v.scrollTo(Number(saved.x)||0,Number(saved.y)||0);
    if(root.ResizeObserver){
     const small=root.matchMedia?.('(max-width:780px)').matches;
     resize=new ResizeObserver(()=>{
       if(q('[data-pair-view]')!==v)return;
       if(options.getProject().workbook?.example==='first-wire'&&small!==root.matchMedia?.('(max-width:780px)').matches){resetCamera();renderAll();return;}
       if(!saved.scale)setZoom();
     });resize.observe(v);
   }
   }
   for(const side of sides){const el=q('[data-pair-scroll="'+side+'"]');if(el)el.scrollTop=Number(saved[side+'Scroll'])||0;}
   update();
  }
  function renderAll(){const el=q('.r145-pair');if(el){el.outerHTML=render();afterRender();}}
  function refilter(){
   clear();resetCamera();
   const toggle=q('[data-pair-action="linked"]');
   if(toggle)toggle.textContent=linkedLabel();
   const panel=q('.pw-surface');if(panel){panel.innerHTML=surface();afterRender();}stash();
  }
  function connect(key){
   const e=model.byKey.get(key);if(!e)return;
   if(start===key){clear();update();return;}
   if(!start||!selected()||M.owner(selected())===M.owner(e)){clear();start=key;update();return;}
   const reason=G.compatibility(selected(),e);if(reason){message=reason;update();return;}
   options.connect(start,key,clear);
  }
  function reveal(key){
   const e=model.byKey.get(key);if(!e)return;
   const id=M.owner(e),outside=![saved.left,saved.right].includes(id);
   if(outside){
    const keep=selected()||index.net(wire).drivers.find(x=>!x.assign&&[saved.left,saved.right].includes(M.owner(x)));
    saved[keep&&M.owner(keep)===saved.right?'left':'right']=id;
   }
   saved.linkedOnly=false;clear();sync();const side=id===saved.left?'left':'right';
   saved[side+'Filter']={page:Math.floor(Math.max(0,pair[side].findIndex(z=>z.key===key))/(saved.compare?M.PAGE:256))};
   saved.leftFilter.unbound=saved.rightFilter.unbound=false;
   inspect=key;renderAll();const pin=qa('[data-pair-pin]').find(el=>el.dataset.pairPin===key);
   pin?.scrollIntoView({block:'nearest',inline:'nearest'});pin?.focus({preventScroll:true});stash();
  }
  function locate(key){
   sync();
   const end=model.byKey.get(key);
   if(!end||![saved.left,saved.right].includes(M.owner(end)))return false;
   if(!visibleKeys.has(key))reveal(key);
   else{
    clear();inspect=key;update();
    const pin=qa('[data-pair-pin]').find(el=>el.dataset.pairPin===key);
    pin?.scrollIntoView({block:'nearest',inline:'nearest'});pin?.focus({preventScroll:true});
   }
   return true;
  }
  function find(){
   const f=q('.pw-search');if(!f)return false;
   saved.searchOpen=true;f.hidden=false;q('[data-pair-action="search"]')?.setAttribute('aria-expanded','true');
   const input=q('[data-pair-search="left"]');input?.focus();input?.select();return true;
  }
  function rename(){
   const el=q('[data-pair-name]');if(!el||!wire)return;
   const old=wire,value=el.value.trim();if(value===old)return;
   try{
    const keys=trackedKeys.slice();options.renameNet(old,value);sync();clear();
    const same=pair?.links.find(e=>e.net===value&&(!keys.length||keys.includes(e.from.key)&&keys.includes(e.to.key)));
    if(same){wire=value;trackedKeys=[same.from.key,same.to.key];}
    message='線名已更新為 '+value;update();
   }
   catch(err){el.setCustomValidity(err.message);el.reportValidity();el.setCustomValidity('');}
  }


  host.addEventListener('click',ev=>{
   const el=ev.target,t=el.closest?.('.r145-pair');if(!t)return;
   const hit=k=>el.closest('[data-pair-'+k+']'),closeMenus=()=>qa('.pw-owner[open]').forEach(m=>m.open=false);
   const menu=hit('picker');for(const d of qa('.pw-owner[open]'))if(d!==menu)d.open=false;
   if(hit('choice')){const b=hit('choice').dataset;closeMenus();pick(b.side,b.pairChoice);return;}
   if(hit('pin')){connect(hit('pin').dataset.pairPin);return;}
   if(hit('reveal')){reveal(hit('reveal').dataset.pairReveal);return;}
   if(hit('inspect')){clear();inspect=hit('inspect').dataset.pairInspect;update();return;}
   if(hit('instance')){clear();options.instance?.(hit('instance').dataset.pairInstance);return;}
   if(hit('edge')){
    clear();const edge=scene.edges[hit('edge').dataset.pairEdge];wire=edge.net;trackedKeys=[edge.source,edge.target];update();
    if(hit('label'))q('[data-pair-name]')?.select();return;
   }
   if(hit('page-step')){
    const {side,pairPageStep}=hit('page-step').dataset;
    saved[side+'Filter'].page=Math.max(0,rows(side).page+Number(pairPageStep));saved[side+'Scroll']=0;refilter();return;
   }
   const a=hit('action')?.dataset.pairAction;
   switch(a){
    case 'start':connect(inspect);return;
    case 'cancel':clear();update();return;
    case 'close':drawer='';update();return;
    case 'settings':options.settings(start||inspect);return;
    case 'trace-path':if(wire)options.tracePath(wire);return;
    case 'rename':rename();return;
    case 'peers':case 'drivers':case 'loads':case 'bidirectional':drawer=drawer===a?'':a;update();return;
    case 'swap':
     for(const suffix of ['','Filter','Scroll'])[saved['left'+suffix],saved['right'+suffix]]=[saved['right'+suffix],saved['left'+suffix]];
     break;
    case 'linked':
     saved.linkedOnly=!saved.linkedOnly;
     for(const side of sides){
      const f=saved[side+'Filter'];
      delete f.unbound;f.page=0;saved[side+'Scroll']=0;
     }
     break;
    case 'reset':saved.linkedOnly=false;saved.leftFilter={};saved.rightFilter={};saved.leftScroll=saved.rightScroll=0;break;
    case 'compare':saved.compare=!saved.compare;saved.leftFilter.page=saved.rightFilter.page=0;break;
    case 'search':if(q('.pw-search').hidden)find();else{saved.searchOpen=false;q('.pw-search').hidden=true;hit('action').setAttribute('aria-expanded','false');}stash();return;
    case 'minus':case 'plus':case 'fit':
     setZoom(a==='fit'?'fit':q('.pw-scene').getBoundingClientRect().width/scene.width*(a==='plus'?1.15:1/1.15));stash();return;
    default:return;
   }
   clear();resetCamera();renderAll();stash();
  });
  host.addEventListener('input',e=>{
   const side=e.target.dataset?.pairSearch;
   if(side){saved[side+'Filter'].query=e.target.value;saved[side+'Filter'].page=0;saved[side+'Scroll']=0;refilter();}
   if(e.target.dataset?.pairLookup){
    const panel=e.target.parentNode,v=e.target.value.trim().toLowerCase();
    let count=0;for(const b of panel.querySelectorAll('button')){b.hidden=!b.textContent.toLowerCase().includes(v);if(!b.hidden)count++;}
    panel.querySelector('p').hidden=!!count;
   }
  });
  host.addEventListener('change',e=>{
   const s=e.target.dataset?.pairGroup;
   if(s){saved[s+'Filter'].group=e.target.value;saved[s+'Filter'].page=0;saved[s+'Scroll']=0;refilter();}
   if(e.target.matches?.('[data-pair-unbound]')){saved.linkedOnly=false;for(const side of sides){saved[side+'Filter'].unbound=e.target.checked;saved[side+'Filter'].page=0;}clear();resetCamera();renderAll();stash();}
  });
  host.addEventListener('scroll',e=>{
   if(e.target.matches?.('[data-pair-view]')){saved.x=e.target.scrollLeft;saved.y=e.target.scrollTop;}
   const s=e.target.dataset?.pairScroll;if(s)saved[s+'Scroll']=e.target.scrollTop;
  },true);
  host.addEventListener('wheel',e=>{
   const svg=q('.pw-scene');if(!svg||!e.target.closest?.('[data-pair-view]')||e.ctrlKey||e.metaKey||e.shiftKey)return;
   e.preventDefault();setZoom(svg.getBoundingClientRect().width/scene.width*(e.deltaY<0?1.12:1/1.12),e);stash();
  },{passive:false});
  host.addEventListener('pointerdown',e=>{
   const v=e.target.closest?.('[data-pair-view]');if(!v||e.button!==0||e.target.closest('[role="button"],[data-pair-label]')||e.target===v&&(e.offsetX>v.clientWidth||e.offsetY>v.clientHeight))return;
   drag={v,id:e.pointerId,x:e.clientX+v.scrollLeft,y:e.clientY+v.scrollTop};v.setPointerCapture(e.pointerId);
  });
  host.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId)drag.v.scrollTo(drag.x-e.clientX,drag.y-e.clientY);});
  for(const t of ['pointerup','pointercancel','lostpointercapture'])host.addEventListener(t,e=>{if(drag?.id===e.pointerId){drag=null;stash();}});
  host.addEventListener('keydown',e=>{
   if(!e.target.closest?.('.r145-pair')||e.isComposing)return;
   if(e.key==='Escape'){const menu=e.target.closest('.pw-owner');if(menu)menu.open=false;clear();update();return;}
   if(e.key==='F2'&&wire){e.preventDefault();e.stopPropagation();q('[data-pair-name]')?.select();return;}
   if(e.key==='Enter'&&e.target.matches('[data-pair-name]')){e.preventDefault();e.stopPropagation();rename();return;}
   if(e.key==='Enter'&&e.target.matches('[data-pair-lookup]')){e.preventDefault();e.target.parentNode.querySelector('button:not([hidden]):not(:disabled)')?.click();return;}
   if(['Enter',' '].includes(e.key)&&e.target.matches('[role="button"]')){
    e.preventDefault();e.stopPropagation();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));
   }
  });
  function trace(from,to,net){
    focusInstance(M.owner(from),M.owner(to));
    saved.leftFilter={query:from.pin};saved.rightFilter={query:to.pin};saved.searchOpen=true;
    wire=net;trackedKeys=[from.key,to.key];
  }
  function member(){
    if(!wire||!pair)return null;
    const choices=pair.links.filter(e=>e.net===wire);
    return choices.find(e=>trackedKeys.includes(e.from.key)&&trackedKeys.includes(e.to.key))||choices[0];
  }
  function focusBoundary(left,right){
   focusInstance(left,right);
   sync();
   saved.linkedOnly=Boolean(pair.links.length&&matched.hidden);
   saved.searchOpen=false;
  }
  function focusInstance(id,second){
   sync();
   const normalize=x=>x==='top'?M.TOP:x;
   const left=normalize(id),right=normalize(second);
   if(model.objects.some(o=>o.id===left)){
    const prior=[saved.right,saved.left].find(x=>x&&x!==left);
    saved.left=left;saved.linkedOnly=false;saved.right=right||prior;Object.assign(saved,scope());
    saved.leftFilter={};saved.rightFilter={};saved.leftScroll=saved.rightScroll=0;saved.compare=false;
    resetCamera();clear();
   }
  }
  return {render,afterRender,snapshot:state,restore(value={}){
   owner=options.getProject().workbook.projectId;saved=value&&typeof value==='object'&&!Array.isArray(value)?JSON.parse(JSON.stringify(value)):{};clear();index=null;
  },fail(error){message=error.message||String(error);update();},trace,member,focusBoundary,focusInstance,clear,scope,find,locate,fit:()=>setZoom('fit')};
 }
 root.WIUPairWiringUI={create};if(typeof module==='object')module.exports={create};
})(globalThis);
