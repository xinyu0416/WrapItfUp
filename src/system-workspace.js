(function(root){
"use strict";

const M=root.WIUSystemMap,esc=M.esc;
const roles={logic:'一般邏輯',bus:'Bus',cpu:'CPU',fifo:'FIFO',memory:'Memory',peripheral:'Peripheral',clock:'Clock / Reset',collector:'Interrupt'};
const layers={bus:'Bus',data:'Data',control:'控制',irq:'中斷',clock:'Clock',reset:'Reset',debug:'Debug'};
const dims={paths:'功能分組',domains:'時脈域',partitions:'APR 分區'};
const pages={map:'分組階層',rtl:'RTL 結構',system:'相鄰互連',links:'介面追線',flow:'分組全圖'};
const fmt=n=>n.toLocaleString('en-US');
const btn=(action,key,label,sel=false,cls='',title='')=>`<button type="button" data-sys="${action}" data-key="${esc(key)}" class="sy-btn ${cls}" ${title?'title="'+esc(title)+'"':''} ${sel?'aria-pressed="true"':''}>${esc(label)}</button>`;
const options=(obj,val)=>Object.entries(obj).map(([k,v])=>`<option value="${esc(k)}" ${String(val)===k?'selected':''}>${esc(v)}</option>`).join('');
function launcher(){
 return `<button type="button" data-action="system-example" class="sy-launch">
  <svg viewBox="0 0 480 180" aria-hidden="true">
   <g fill="#fff" stroke="#91afc0" stroke-width="1.3">
    <rect x="22" y="23" width="116" height="58" rx="5"/><rect x="22" y="99" width="116" height="58" rx="5"/>
    <rect x="202" y="23" width="76" height="134" rx="5" fill="#d5efea" stroke="#318176"/>
    <rect x="342" y="23" width="116" height="58" rx="5"/><rect x="342" y="99" width="116" height="58" rx="5"/>
   </g>
   <g fill="#19374d" font-size="14" font-family="Consolas,monospace" font-weight="600" text-anchor="middle">
    <text x="80" y="47">Compute</text><text x="80" y="124">Streaming</text>
    <text x="240" y="86" fill="#00685e">Fabric</text><text x="400" y="47">Memory</text><text x="400" y="124">Peripherals</text>
   </g>
   <g fill="#476479" font-size="12" font-family="Consolas,monospace" text-anchor="middle">
    <text x="80" y="65">16 cores</text><text x="80" y="142">16 lanes</text>
    <text x="240" y="104">AXI</text><text x="400" y="65">16 banks</text><text x="400" y="142">APB</text>
   </g>
   <path stroke="#00776d" stroke-width="2.4" d="M138 48h58m-58 76h58M278 48h58m-58 76h58"/>
   <path stroke="#456283" stroke-dasharray="5 3" stroke-width="1.5" d="M144 57h58m-58 76h58M284 57h58m-58 76h58"/>
   <path fill="#006e65" d="M202 48l-9 -5v10zM202 124l-9 -5v10zM342 48l-9 -5v10zM342 124l-9 -5v10z"/>
   <path fill="#456283" d="M138 57l8 -4v8zM138 133l8 -4v8zM278 57l8 -4v8zM278 133l8 -4v8z"/>
  </svg>
  <span><strong>探索 Atlas SoC <b>→</b></strong><small>5 個子系統 · 128 顆方塊 · 追蹤 AXI 與位元切片</small></span>
 </button>`;
}
const own=(obj,k)=>obj&&Object.hasOwn(obj,k)&&typeof obj[k]==='string'?obj[k]:'';
const pathName=s=>String(s||'').split('/').map(x=>x.trim()).filter(Boolean).slice(0,12).join('/');
const makeState=()=>({page:'map',hub:'',boundary:'',dim:'paths',depth:2,path:'',fold:[],id:'',link:'',net:'',channel:'',layers:Object.keys(layers),zoom:1});
const picker=(items,key,attr)=>`<select aria-label="${esc(attr)}" data-choice="${key}">${items}</select>`;
const protocol=l=>l.protocol==='Signal'?layers[l.layer]||l.name:l.protocol;
const label=l=>l.protocol==='Signal'?protocol(l):protocol(l)+' · '+l.name;
function index(project){
 const a=project.workbook.architecture||{},suggest=root.WIUSystemHierarchy.suggest(project),links=root.WIUSystemLinks.build(project);
 const rows=project.instances.map(i=>{
  const role=own(a.roles,i.id),saved=Object.hasOwn(a.paths||{},i.id);
  return {id:i.id,name:i.name,module:i.module,role:Object.hasOwn(roles,role)?role:'logic',
   paths:pathName(saved?own(a.paths,i.id):suggest[i.id]),suggestion:!saved&&!!suggest[i.id],
   domains:own(a.domains,i.id),partitions:own(a.partitions,i.id),note:own(a.notes,i.id),edges:[]};
 });
 const byId=new Map(rows.map(r=>[r.id,r])),top={id:'@top',name:project.top,module:'Top 對外接腳',edges:[]};byId.set(top.id,top);
 const priority=l=>['AXI','APB','Ready/Valid','Signal'].indexOf(l.protocol)*10+Object.keys(layers).indexOf(l.layer);
 for(const l of links.links)for(const id of new Set([l.a,l.b]))byId.get(id)?.edges.push(l);
 for(const r of byId.values())r.edges.sort((a,b)=>priority(a)-priority(b));
 return {rows,byId,links,top,groups:{},project};
}

function create(host){
 let state=makeState(),owner='',data=null,shell=null,searchTimer,prevWidth=0,watch,query='',trail=[];
 const find=s=>shell?.querySelector(s);
 const selected=()=>data.byId.get(state.id);
 const group=()=>data.groups[state.dim]||=(M.group(data.rows,r=>state.dim==='paths'?r.paths:r[state.dim]||'未標註'));

 function restore(raw){
  const s=makeState();
  if(raw&&typeof raw==='object'){
    if(Object.hasOwn(pages,raw.page))s.page=raw.page==='system'&&!raw.flowVersion?'flow':raw.page;s.flowVersion=1;
    if(Object.hasOwn(dims,raw.dim))s.dim=raw.dim;
    for(const k of ['id','net','link','channel','path','sigKey','hub','boundary'])if(typeof raw[k]==='string')s[k]=raw[k];
    if(Array.isArray(raw.fold))s.fold=raw.fold.filter(x=>typeof x==='string').slice(0,4000);
    if(Array.isArray(raw.layers))s.layers=Object.keys(layers).filter(k=>raw.layers.includes(k));
    if(Number.isInteger(raw.depth))s.depth=Math.max(1,Math.min(14,raw.depth));
    if(Number.isFinite(raw.zoom))s.zoom=Math.min(2,Math.max(.18,raw.zoom));
  }
  state=s;owner=host.get()?.workbook?.projectId||'';data=null;trail=[];query='';
 }
 function snapshot(){return owner===host.get()?.workbook?.projectId?{...state,flowVersion:1,fold:[...state.fold],layers:[...state.layers]}:null}
 function mount(el){
   if(!el)return;
   clearTimeout(searchTimer);watch?.disconnect();shell=el;
   const p=host.get();
   if(owner!==p.workbook.projectId)restore(null);
   data=index(p);
   if(!selected()||state.id==='@top')state.id=data.rows[0]?.id||'';
   if(!group().byPath.has(state.path))state.path='';
   if(!data.rows.length){
     shell.innerHTML='<div class="sy-empty"><h2>還沒有方塊</h2><p>放入子模組後，即可按功能分組、檢視 RTL 結構及追線。</p><button data-tab="modules">放入子模組</button> <button data-action="import-rtl">匯入 RTL</button> <button data-action="system-example">探索 Atlas SoC</button></div>';return;
   }
   shell.innerHTML=`<div class="sy-head">
     <div class="sy-pg"></div>
     <div class="sy-search"><input type="search" aria-label="搜尋方塊、模組、訊號或接腳" placeholder="搜尋方塊、介面或線" autocomplete="off"><div class="sy-results" hidden></div></div>
     <button type="button" class="sy-btn studio-detail" aria-expanded="false">明細</button>${btn('help','','說明')}</div><div class="sy-tools"></div>
     <div class="sy-body"><section class="sy-stage" aria-label="系統圖面"></section><aside class="sy-side" aria-label="所選項目"></aside></div>`;
   el.addEventListener('click',click);
   el.addEventListener('keydown',e=>{
     if(e.isComposing||e.keyCode===229)return;
     if(e.target.matches('svg [role=button]')&&['Enter',' '].includes(e.key)){e.preventDefault();click(e);}
     if(e.key==='Escape')hideResults();
     if(e.target.matches('.sy-search input')&&e.key==='Enter'){
        e.preventDefault();clearTimeout(searchTimer);results();find('.sy-results button')?.click();
     }
   });
   el.addEventListener('change',e=>{
    const k=e.target.dataset.choice,val=e.target.value;
    if(k==='hub'){state.hub=val;state.boundary='';draw();}
    if(k==='dim'){state.dim=val;state.path='';state.fold=[];draw();}
    if(k==='depth'){state.depth=Number(val);state.fold=[];draw();}
    if(k==='target')choose(val,true);
   });
   const input=find('.sy-search input');input.value=query;
   input.addEventListener('input',()=>{query=input.value;clearTimeout(searchTimer);searchTimer=setTimeout(results,90)});
   input.addEventListener('focus',results);
   el.addEventListener('focusout',()=>setTimeout(()=>{if(!find('.sy-search')?.contains(document.activeElement))hideResults()},120));
   draw(false,false);prevWidth=find('.sy-stage').clientWidth;
   watch=new ResizeObserver(()=>{if(!shell?.isConnected)return;const w=find('.sy-stage')?.clientWidth;if(w&&w!==prevWidth){prevWidth=w;draw(true,false);}});
   watch.observe(find('.sy-stage'));
 }
 function hideResults(){clearTimeout(searchTimer);const box=find('.sy-results');if(box)box.hidden=true;}
 function results(){
   if(!shell?.isConnected)return;
   const box=find('.sy-results'),q=query.toLowerCase().trim();if(!box||!q)return hideResults();
   const found=[];
   if(state.page==='rtl'&&data.scan){
     for(const [id,children] of Object.entries(data.scan.children)){
       const indexChild=(t,path)=>{
         const full=path+'.'+t.name;
         if((t.name+' '+t.module+' '+full).toLowerCase().includes(q)){
           found.push([t.name.toLowerCase()===q?0:1,btn('subnode',JSON.stringify([id,full]),full+' · '+t.module,false,'sy-result')]);
         }
         for(const sub of t.children)indexChild(sub,full);
       };
       for(const child of children)indexChild(child,byName(id));
     }
   }
   for(const row of data.rows){
     const s=(row.name+' '+row.module+' '+row.paths).toLowerCase();
     if(s.includes(q))found.push([row.name.toLowerCase()===q?0:2,btn('pick',row.id,row.name+'  ·  '+row.module,false,'sy-result')]);
   }
   data.links.links.forEach((l,i)=>{
     const names=(l.protocol+' '+l.name).toLowerCase();
     if(l.a==='@top'&&l.b==='@top')return;
     const hit=l.signals.findIndex(s=>[s.name,s.sourceNet||'',s.src,s.dst].some(n=>n.toLowerCase().includes(q)));
     if(hit<0&&!names.includes(q))return;
     const s=l.signals[hit<0?0:hit],a=data.byId.get(s.from),b=data.byId.get(s.to);
     found.push([[s.name,s.src,s.dst].some(n=>n.toLowerCase()===q)?0:1,btn('result',i+':'+Math.max(0,hit),s.name+' · '+a.name+' → '+b.name,false,'sy-result')]);
   });
   found.sort((a,b)=>a[0]-b[0]);box.hidden=false;
   box.innerHTML='<div class="sy-hint">'+found.length+' 筆結果'+(found.length>60?' · 顯示前 60 筆':'')+'</div>'+found.slice(0,60).map(n=>n[1]).join('');
 }
 const byName=id=>data.byId.get(id)?.name||'';
 function edit(){
   const row=selected(),a=data.project.workbook.architecture||{};
   const fields={paths:'功能路徑',domains:'時脈域',partitions:'APR 分區'};
   const count=data.rows.filter(r=>r.module===row.module).length;
   const form=Object.entries(fields).map(([k,v])=>`<label>${v}<input id="sy-${k}" list="sy-options-${k}" maxlength="160" value="${esc(row[k])}" placeholder="${k==='paths'?'例  Compute / Tile 0 / Memory':'未標註'}"><datalist id="sy-options-${k}">${[...new Set(data.rows.map(r=>r[k]).filter(Boolean))].map(t=>`<option value="${esc(t)}"></option>`).join('')}</datalist></label>`).join('');
   host.openDialog('方塊設定 · '+row.name,`<div class="sy-form"><p>以 / 分隔巢狀功能分組，最多 12 層。分區與時脈標記彼此獨立，雙時脈元件可留白並註記。</p>
   ${form}<label>功能角色<select id="sy-roles">${options(roles,row.role)}</select></label>
   <label>設計註記<textarea id="sy-notes" rows="4" maxlength="3000" placeholder="用途、設計決策、待確認事項">${esc(row.note)}</textarea></label>
   ${count>1?`<label class="sy-tick"><input type="checkbox" id="sy-all"> 將功能角色套用至同模組的 ${count} 顆方塊</label>`:''}
   <p>設定隨專案保存，不改動 RTL 或實際接線。</p></div>`,'套用',()=>{
     const get=k=>host.dialog.querySelector('#sy-'+k).value.trim();
     if(get('paths').split('/').filter(t=>t.trim()).length>12)throw Error('功能路徑最多 12 層');
     const values={paths:pathName(get('paths')),partitions:get('partitions'),domains:get('domains'),roles:get('roles'),notes:get('notes')};
     const bulk=host.dialog.querySelector('#sy-all')?.checked;
     const after={...a};
     for(const [k,v] of Object.entries(values))after[k]={...a[k],[row.id]:v};
     if(bulk)after.roles={...after.roles,...Object.fromEntries(data.rows.filter(r=>r.module===row.module).map(i=>[i.id,values.roles]))};
     if(row[state.dim]!==values[state.dim])state.path='';
     host.change('編輯 '+row.name+' 的架構設定',p=>p.workbook.architecture=after);host.dialog.close();
   });
 }

 function bulk(){
    const a=data.project.workbook.architecture||{},active=group().byPath.get(state.path)||group().tree;
    const ids=new Set(state.path?active.members.map(r=>r.id):[]);
    const text={...dims,roles:'功能角色'};
    const controls=`<div class="sy-form">
     <p>每次更新一個欄位，既有接線和 RTL 維持原樣。取消勾選可保留個別設定。</p>
     <div class="sy-bulk-control"><label>更新欄位<select id="sy-field">${options(text,state.dim)}</select></label><label>新值<span id="sy-value"></span></label></div>
     <input id="sy-filter" type="search" placeholder="篩選方塊、模組或功能路徑" aria-label="篩選方塊">
     <div class="sy-actions"><button type="button" id="sy-add">勾選篩選結果</button> <button type="button" id="sy-remove">取消篩選結果</button> <button type="button" id="sy-none">清空勾選</button></div>
     <b id="sy-total"></b><div class="sy-bulk-list"></div>
     <p>搜尋會保留已勾選的方塊。勾選「僅填入空白」可避免覆寫已填資料。</p>
     <label class="sy-tick"><input id="sy-keep" type="checkbox">僅填入空白</label>
     </div>`;
    const get=s=>host.dialog.querySelector(s),field=()=>get('#sy-field').value;
    const rows=()=>data.rows.filter(r=>ids.has(r.id)&&(!get('#sy-keep').checked||!own(a[field()],r.id)));
    host.openDialog('批次分組與標記',controls,'套用到勾選項目',()=>{
       const k=field(),v=get('#sy-new').value.trim(),selectedRows=rows();
       if(!v||!selectedRows.length)throw Error('請填入新值，並選擇至少一個可更新的方塊。');
       if(k==='paths'&&(!pathName(v)||v.split('/').filter(t=>t.trim()).length>12))throw Error('請輸入 1 到 12 層的功能路徑。');
       const update=Object.fromEntries(selectedRows.map(r=>[r.id,k==='paths'?pathName(v):v]));
       const after={...a,[k]:{...a[k],...update}};state.path='';state.fold=[];
       if(k!=='roles')state.dim=k;
       state.id=selectedRows[0].id;
       host.change('更新 '+selectedRows.length+' 顆方塊的'+text[k],p=>p.workbook.architecture=after);host.dialog.close();
    });
    const filtered=()=>{const q=get('#sy-filter').value.trim().toLowerCase();return data.rows.filter(r=>(r.name+' '+r.module+' '+r.paths).toLowerCase().includes(q));};
    const status=()=>{get('#sy-total').textContent='顯示 '+filtered().length+' 顆 · 已勾選 '+ids.size+' 顆 · 將更新 '+rows().length+' 顆';};
    const fill=()=>{
      const k=field();
      get('.sy-bulk-list').innerHTML=filtered().map(r=>`<label class="sy-tick"><input type="checkbox" data-member="${esc(r.id)}" ${ids.has(r.id)?'checked':''}><span>${esc(r.name)}</span><small>${esc(k==='roles'?roles[r.role]:r[k]||'未設定')}</small></label>`).join('');
      status();
    };
    const refresh=()=>{
       const k=field();
       get('#sy-value').innerHTML=k==='roles'?`<select id="sy-new">${options(roles,'logic')}</select>`:`<input id="sy-new" placeholder="${k==='paths'?'例如 Compute / Group A':'填入標記'}" list="sy-values" maxlength="160"><datalist id="sy-values">${[...new Set(data.rows.map(r=>r[k]).filter(Boolean))].map(v=>`<option value="${esc(v)}"></option>`).join('')}</datalist>`;
       fill();
    };
    get('#sy-field').onchange=refresh;
    get('#sy-filter').oninput=fill;
    get('#sy-keep').onchange=status;
    get('.sy-bulk-list').onchange=e=>{const id=e.target.dataset.member;if(e.target.checked)ids.add(id);else ids.delete(id);status()};
    get('#sy-add').onclick=()=>{for(const r of filtered())ids.add(r.id);fill()};
    get('#sy-remove').onclick=()=>{for(const r of filtered())ids.delete(r.id);fill()};
    get('#sy-none').onclick=()=>{ids.clear();fill()};
    refresh();
 }


 function layout(mode){
   const r=selected(),api=root.WIUSystemPlacement,p=data.project,plan=api.plan(p,r.id,data.links.links,mode);
   const side={left:'左',right:'右',top:'上',bottom:'下'};
   const counts=Object.entries(plan.counts).map(([k,n])=>side[k]+'側 '+n).join('　');
   const summary=(plan.peers||[]).map(peer=>`<div>${esc(peer.name)}　${esc(side[peer.side]||peer.side)}側 · ${esc(peer.count)} pins</div>`).join('');
   host.openDialog('接腳排列預覽 · '+r.name,`<div class="sy-form"><b>${mode==='horizontal'?'橫向 Bus · 上下接腳':'直立方塊 · 左右接腳'}</b><div>${esc(counts)}</div>${summary}
    <p>依對端整理接腳，保留訊號的實際方向。套用至 Top 接線圖後可復原。</p>${plan.warnings.map(t=>'<p>'+esc(t)+'</p>').join('')}${plan.blocked||!plan.changed?'<b>'+esc(plan.blocked||'目前已採用此排列')+'</b>':''}</div>`,
    plan.blocked||!plan.changed?'':'套用至接線圖',()=>{host.change('調整 '+r.name+' 接腳排列',pr=>api.apply(pr,r.id,plan));host.dialog.close()});
 }


 function info(){
   const r=selected(),a=data.project,st=data.links.stats;
   const right=r.edges.map(l=>{
     const peer=l.a===r.id?l.b:l.a;
     return `<button type="button" class="sy-item" data-sys="link" data-key="${esc(l.id)}"><span><b>${esc(label(l))}</b><small>${esc(byName(peer))}</small></span><em>${l.signals.length} ›</em></button>`;
   }).join('');
   const packed=a.connections.filter(c=>c.instance===r.id&&/[{[]/.test(c.expr||''));
   return `<div class="sy-info"><div class="sy-kicker">所選方塊 ${btn('edit','','設定')}</div>
    <h3>${esc(r.name)}</h3><div class="sy-sub">${esc(r.module)} · ${esc(roles[r.role])}</div>
    <dl><dt>功能${r.suggestion?' (建議)':''}</dt><dd>${esc(r.paths.replaceAll('/',' / ')||'未分組')}</dd><dt>時脈域</dt><dd>${esc(r.domains||'未標註')}</dd><dt>APR</dt><dd>${esc(r.partitions||'未標註')}</dd></dl>
    ${r.note?`<p class="sy-note">${esc(r.note)}</p>`:''}
    <div class="sy-actions">${btn('page','links','追蹤介面 →',false,'sy-main')}${btn('to-architecture','','在架構圖定位')}${btn('table','','接線表')}${btn('sheet','','模組')}</div></div>
    <div class="sy-info"><div class="sy-kicker">相連介面與訊號組 <b>${r.edges.length}</b></div>${right||'<p>尚未找到直接連線。</p>'}</div>
    ${packed.length?`<div class="sy-info"><div class="sy-kicker">拼接與切片</div>${packed.map(c=>btn('bits',c.port,c.port+'  ›',false,'sy-code')).join('')}</div>`:''}
    <div class="sy-info"><div class="sy-kicker">依對端排列 Top 接腳</div><div class="sy-actions">${btn('layout','vertical','左右排列')}${btn('layout','horizontal','上下 Bus')}</div></div>
    <div class="sy-info"><div class="sy-kicker">專案索引</div><p>${fmt(st.linkedNets)} / ${fmt(st.nets)} 條線可追蹤<br>${st.constants} 個常數 · ${st.open} 個空接</p>${btn('report','','檢視判讀範圍')}</div>`;
 }
 function signalPanel(l){
   if(!l)return info();
   const list=l.signals,channels=[...new Set(list.map(s=>s.channel).filter(Boolean))];
   if(!channels.includes(state.channel))state.channel='';
   const filtered=list.filter(s=>!state.channel||s.channel===state.channel);
   const s=filtered.find(s=>s.name===state.net&&(!state.sigKey||keyOf(s)===state.sigKey))||filtered.find(s=>s.name===state.net)||filtered[0];
   state.net=s.name;state.sigKey=keyOf(s);
   const a=data.byId.get(s.from),b=data.byId.get(s.to);
   const stem=n=>esc(n.name)+(n.domains?' · '+esc(n.domains):'');
   const domainWarn=a.domains&&b.domains&&a.domains!==b.domains?'時脈域標註不同，請核對跨域設計。':'';
   const spec=[['D',/_(?:wdata|rdata|pwdata|prdata|data)$/i],['A',/_(?:awaddr|araddr|paddr)$/i],['I',/_(?:awid|arid|rid|bid)$/i]].map(([k,re])=>{
      const widths=[...new Set(list.filter(t=>re.test(t.name)).map(t=>t.width).filter(Boolean))];
      return widths.length?k+widths.join('/'):'';
   }).filter(Boolean).join(' · ');
   const bits=[[a,s.src],[b,s.dst]].map(([r,port])=>r.id!=='@top'?'<div data-packed-id="'+esc(r.id)+'" data-packed-port="'+esc(port)+'">'+(root.WIUSystemBits.inspect(data.project,r.id,port,s.name)?.html||'')+'</div>':'').filter(Boolean).join('');
   return `<div class="sy-info"><div class="sy-kicker">${esc(protocol(l))} · ${list.length} 筆 ${btn('back-info','','方塊設定')}</div>
    <h3>${esc(l.name)}</h3>${spec?`<div class="sy-sub">${esc(spec)}</div>`:''}
    ${[...l.issues,domainWarn].filter(Boolean).map(t=>`<p class="sy-alert">${esc(t)}</p>`).join('')}
    <div class="sy-chan">${channels.length>1?btn('channel','','全部',!state.channel)+channels.map(c=>btn('channel',c,c,c===state.channel)).join(''):''}</div>
    <div class="sy-ls">${filtered.map(t=>`<button data-sys="signal" data-key="${list.indexOf(t)}" ${s===t?'aria-pressed="true"':''}><span>${t.duplex?'↔':t.from===state.id?'→':'←'}</span><code title="${esc(t.src+t.srcRange+' → '+t.dst+t.dstRange)}">${esc(t.name+t.range)}</code><em>${t.width??'?'}b</em></button>`).join('')}</div></div>
    <div class="sy-info sy-net"><button class="studio-copy" type="button" data-route="${esc([s.name+s.range,a.name+'.'+s.src+s.srcRange,b.name+'.'+s.dst+s.dstRange].join('\n'))}">複製兩端</button><h4>${esc((s.sourceNet?s.sourceNet+' → ':'')+s.name+s.range)}</h4><small>${s.duplex?'雙向端點':'Driver'}</small><div>${stem(a)}</div><code>${esc(s.src+s.srcRange)}</code>
     <small>${s.duplex?'另一端':'Load'}</small><div>${stem(b)}</div><code>${esc(s.dst+s.dstRange)}</code>
     <div class="sy-actions">${host.editableHierarchy?.()?btn('trace','all','跨層追線',false,'sy-main'):''}${btn('trace','table','定位接線表',false,host.editableHierarchy?.()?'':'sy-main')}${btn('trace','pair','兩端接線圖')}</div>
     ${bits}</div>
     <div class="sy-info"><p>依接腳與名稱推測介面。箭頭以所選方塊為基準，→ 送出、← 接收。</p>${btn('report','','檢視判讀範圍')}</div>`;
 }
 const keyOf=s=>JSON.stringify([s.from,s.src,s.srcRange,s.to,s.dst,s.dstRange,s.name]);
 const targetMenu=()=>picker(data.rows.map(r=>`<option value="${esc(r.id)}" ${r.id===state.id?'selected':''}>${esc(r.name)}</option>`).join(''),'target','選擇方塊');
 const visible=()=>selected().edges.filter(l=>state.layers.includes(l.layer));
 function tree(){
   const editable=host.editableHierarchy?.();
   if(editable){
     const H=root.WIUHierarchy,p=editable.project;
     const render=(scope,path)=>'<ul>'+scope.instances.map(i=>{
       const next=path.concat(i.id),m=H.definition(p,i),body=m&&H.body(p,m.id);
       const text=esc(i.name)+' · '+esc(i.module);
       if(!body)return '<li><code>'+text+'</code> <small>'+(m&&H.external(m)?'外部 RTL':'黑盒')+'</small></li>';
       return '<li><details open><summary>'+text+'</summary><button data-action="h-path" data-path="'+esc(JSON.stringify(next))+'">進入內部</button>'+render(body,next)+'</details></li>';
     }).join('')+'</ul>';
     return '<div class="sy-tree"><h3>'+esc(data.project.top)+'</h3><p>目前工作簿中已建立的子圖。每一條路徑共用對應的模組定義。</p>'+render(data.project,editable.path)+'</div>';
   }
   const scan=data.scan||=root.WIUSystemHierarchy.scan(data.project);
   const moduleLink=t=>{const m=data.project.modules.find(d=>d.name===t.module);return m?btn('module',m.id,t.module,false,'sy-code'):'<span>'+esc(t.module)+'</span>'};
   const leaf=(t,path)=>`<li data-rtl-node="${esc(path)}"><code>${esc(t.name)}</code> ${moduleLink(t)} ${t.status?`<small>${esc(t.status)}</small>`:''}</li>`;
   const branch=(t,prefix)=>{const path=prefix+'.'+t.name;return t.children?.length?`<li data-rtl-node="${esc(path)}"><details open><summary>${esc(t.name)} · ${esc(t.module)}</summary>${moduleLink(t)}<ul>${t.children.map(child=>branch(child,path)).join('')}</ul></details></li>`:leaf(t,path);};
   return `<div class="sy-tree"><h3>${esc(data.project.top)}</h3>
   <p>Top 直接例化 ${data.rows.length} 顆。下層依匯入原始碼中的明確宣告列出。</p>
   ${scan.warnings.length?`<details class="sy-warnings"><summary>解析範圍 · ${scan.warnings.length} 項說明</summary>${scan.warnings.map(t=>`<p>${esc(t)}</p>`).join('')}</details>`:''}
   <ul>${data.rows.map(r=>{
    const kids=scan.children[r.id]||[];
    return `<li>${btn('pick',r.id,r.name,r.id===state.id,'sy-code')} <span>${esc(r.module)}</span> ${kids.length?`<details open><summary>下層方塊 · ${kids.length}</summary><ul>${kids.map(t=>branch(t,r.name)).join('')}</ul></details>`:''}</li>`;
   }).join('')}</ul></div>`;
 }

 function topology(w){
   const model=root.WIUSystemTopology.summarize(data,state.layers);
   let center=model.nodes.get(state.hub)||model.best;
   if(!center.edges.length&&!center.internal.length&&model.best.edges.length)center=model.best;
   state.hub=center.id;
   const edges=center.edges,edge=edges.find(e=>e.id===state.boundary)||edges.find(e=>e.types.has('AXI')||e.types.has('APB'))||edges.find(e=>e.a!=='t'&&e.b!=='t')||edges[0];
   state.boundary=edge?.id||'';
   const items=[...model.nodes.values()].map(n=>`<option value="${esc(n.id)}" ${n===center?'selected':''}>${esc(n.name)}</option>`).join('');
   const tools='<span class="sy-hint sy-nomargin">中心分組</span>'+picker(items,'hub','中心分組')+btn('root-open',center.id,center.id==='t'?'Top 接腳':'查看成員');
   const types=[...new Set(data.links.links.map(l=>l.layer))],toggle='<div class="sy-chan">'+btn('layer','all','全部',types.every(k=>state.layers.includes(k)))+types.map(k=>btn('layer',k,layers[k],!types.every(t=>state.layers.includes(t))&&state.layers.includes(k),'',types.every(t=>state.layers.includes(t))?'只看 '+layers[k]:state.layers.includes(k)?types.filter(t=>state.layers.includes(t)).length===1?'恢復全部':'移除 '+layers[k]:'加入 '+layers[k])).join('')+'</div>';
   const counts=(e)=>e.links.map(l=>l.signals.length).reduce((a,b)=>a+b,0);
   const pairName=e=>esc(model.nodes.get(e.a).name)+(e.forward&&e.reverse?' ↔ ':e.forward?' → ':' ← ')+esc(model.nodes.get(e.b).name);
   const card=(e)=>`<button type="button" data-sys="boundary" data-key="${esc(e.id)}" class="sy-pair" ${e===edge?'aria-pressed="true"':''}><b>${pairName(e)}</b><span>${[...e.types.keys()].map(k=>esc(layers[k]||k)).join(' / ')} · ${e.links.length} 組</span><span>${fmt(counts(e))} 筆路徑</span></button>`;
   const other=[...model.pairs.values()].filter(e=>!edges.includes(e));
   const links=edge?.links||center.internal;
   const pair=root.WIUSystemTopology.singlePair(links);
   const pairButton=pair?btn('focus-pair',pair.id,'只看兩端',false,'sy-focus-pair',byName(pair.a)+' ↔ '+byName(pair.b)):'';
   const arrow=l=>l.signals.some(s=>s.duplex||s.from!==l.a)?l.signals.some(s=>s.duplex||s.from===l.a)?'⇄':'←':'→';
   const member=links.map(l=>`<button type="button" class="sy-item" data-sys="detail" data-key="${esc(l.id)}"><span><b>${esc(label(l))}</b><small>${esc(byName(l.a))} ${arrow(l)} ${esc(byName(l.b))}</small></span><em>${l.signals.length} ›</em></button>`).join('');
   const band=[...model.nodes.values()].filter(n=>n!==center&&n.internal.length).map(n=>btn('focus-group',n.id,n.name+' · '+n.internal.length));
   const internal=center.internal.length?`<details class="sy-internal"><summary>分組內部 · ${esc(center.name)} (${center.internal.length})</summary>${center.internal.map(l=>btn('detail',l.id,label(l)+' · '+byName(l.a)+' ⇄ '+byName(l.b))).join('')}</details>`:'';
   const description=`<div class="sy-meta">${esc(data.project.top)}　·　${model.nodes.size-1} 組　·　${data.rows.length} 顆方塊　·　${fmt(data.project.connections.length)} 筆接腳接線${data.rows.some(r=>r.suggestion)?'　·　含建議分組':''}</div>`;
   const main=edges.length?root.WIUSystemTopology.picture({model,center:center.id,width:w,selected:edge.id,labels:layers}):'<p>此分組在所選圖層沒有跨組連線。</p>';
   const outside=other.length?'<div class="sy-subhead">其他分組間連線</div><div class="sy-others">'+other.map(card).join('')+'</div>':'';
   const aux=band.length?'<div class="sy-subhead">分組內部連線數</div><div class="sy-actions">'+band.join('')+'</div>':'';
   return {tools,helper:toggle+description+'<div class="sy-hint">只畫中心直接相連的分組 · × 表示介面組數 · 每個接收端各算 1 條路徑</div>',
     pic:main+outside+internal+aux,
     aside:`<div class="sy-info"><div class="sy-kicker">所選連線 ${btn('report','','判讀範圍')}</div><h3>${edge?pairName(edge):esc(center.name)}</h3><div class="sy-sub">${links.length} 組 · ${edge?fmt(counts(edge))+' 筆端點路徑':'分組內部'}</div>
     ${pairButton}<p>選介面查兩端接腳 · 右側數字為路徑數</p>${member||'<p>這裡尚無連線，請調整篩選或切換中心。</p>'}</div>`};
 }


 function draw(keep=false,save=true){
   const a=find('.sy-stage'),side=find('.sy-side'),tools=find('.sy-tools');
   if(!a||!side)return;
   const oldY=keep?a.scrollTop:0,oldX=keep?a.scrollLeft:0,w=Math.max(300,a.clientWidth-44);
   find('.sy-pg').innerHTML=Object.entries(pages).map(([key,v])=>btn('page',key,v,state.page===key)).join('');
   shell.classList.toggle('sy-overview',state.page==='flow');
   if(state.page==='flow'){
     side.innerHTML=tools.innerHTML='';a.innerHTML=host.flow.render(true,()=>root.WIUSlides.system({data,state:{...state,page:'system'},group:group().tree,editable:host.editableHierarchy?.(),selected:selected(),link:null,layers,host}));host.flow.afterRender();if(save)host.stash();return;
   }
   const zoom='';
   const icon=root.WIUWorkspaceView.icon;
   const scale=btn('zoom','-','−',false,'','縮小')+btn('zoom','0',Math.round(state.zoom*100)+'%',false,'','恢復 100%')+btn('zoom','+','+',false,'','放大')+btn('fit','','完整圖',false,'','符合畫面');
   const deck='<button class="slide-entry" type="button" data-sys="slide" title="16:9 圖面、複製及匯出">'+icon('screen')+'簡報</button>';
   const exports=btn('copy','','複製圖片',false,'drawing-copy','複製圖面到剪貼簿')+btn('svg','','SVG',false,'','下載目前圖面')+btn('png','','PNG',false,'','下載目前圖面');
   let pic='',aside='',tool='',helper='';
   if(state.page==='system'){
    const overview=topology(w);tool=overview.tools+zoom;helper=overview.helper;pic=overview.pic;aside=overview.aside;
   }else if(state.page==='map'){
    const n=group().byPath.get(state.path)||group().tree,parts=state.path?state.path.split('/'):[];
    const crumb=[btn('scope','',data.project.top,!state.path),...parts.map((t,i)=>btn('scope',parts.slice(0,i+1).join('/'),t,i===parts.length-1))].join('<span>›</span>');
    tool=picker(options(dims,state.dim),'dim','分組方式')+picker(options({1:'展開 1 層',2:'展開 2 層',3:'展開 3 層',14:'展開全部'},state.depth),'depth','顯示深度')+btn('locate','','定位所選')+btn('bulk','','批次分組')+zoom;
    const mode=state.dim==='paths'?(n.members.some(r=>r.suggestion)?'依名稱建議的功能分組 · 非 RTL 例化':'功能分組 · 實際例化請看「RTL 結構」'):state.dim==='domains'?'依手動時脈標記分組 · 未執行 CDC 檢查':'依 APR 標記分組 · 不代表實際位置';
    helper=`<div class="sy-trail">${crumb}</div><div class="sy-meta">${esc(mode)} · ${n.members.length} 顆方塊${!state.path?' · '+fmt(data.project.connections.length)+' 筆接腳接線':''}</div>`;
    pic=M.map(n,{width:w,title:n.name||data.project.top,depth:state.depth,folded:new Set(state.fold),selected:state.id,header:n.kids.size+' 組 / '+n.members.length+' 顆方塊'});
    aside=info();
    helper+=`<div class="sy-hint">點分組名稱進入，＋ / − 展開或收合，點方塊查看介面。</div>`;
   }else if(state.page==='rtl'){
    tool=targetMenu()+btn('locate','','定位所選')+btn('tree','open','展開全部')+btn('tree','close','收合全部');
    pic=tree();aside=info();
   }else{
    const r=selected(),links=visible();
    const l=links.find(l=>l.id===state.link)||links[0];state.link=l?.id||'';
    tool=(trail.length?btn('back','','← 上一顆'):'')+targetMenu()+btn('locate','','回階層圖')+zoom;
    const types=[...new Set(r.edges.map(l=>l.layer))];
    helper=`<div class="sy-chan">${btn('layer','all','全部',types.every(k=>state.layers.includes(k)))}${types.map(k=>btn('layer',k,layers[k],!types.every(t=>state.layers.includes(t))&&state.layers.includes(k),'',types.every(t=>state.layers.includes(t))?'只看 '+layers[k]:state.layers.includes(k)?types.filter(t=>state.layers.includes(t)).length===1?'恢復全部':'移除 '+layers[k]:'加入 '+layers[k])).join('')}</div>
     <div class="sy-hint">點連線查訊號，點右側方塊繼續追線。實線送出，虛線接收。</div>`;
    pic=links.length?M.fan({width:w,focus:r,links,byId:data.byId,chosen:state.link,caption:label,role:roles[r.role],domain:r.domains}):`<p class="sy-blank">${r.edges.length?'此篩選未包含任何介面，請選「全部」。':'沒有可追蹤的直接連線。'}</p>`;
    aside=signalPanel(l);
   }
   tools.innerHTML=tool+'<div class="slides-dock"></div>';
   a.innerHTML=helper+'<div class="sy-paper">'+pic+'</div>';
   const filters=a.querySelector(':scope > .sy-chan');
   if(filters&&tools.clientWidth>=1040)tools.prepend(filters);
   const svg=a.querySelector('svg.sys-art');if(svg)svg.style.zoom=state.zoom;
   const scope=state.page==='system'?'中心分組的直接連線':state.page==='map'?'分組與成員':state.page==='links'?'單一方塊的介面':'例化關係';
   find('.slides-dock').innerHTML='<span class="dock-meta">'+scope+'</span>'+(svg?scale+'<i></i>'+exports:'')+deck;
   const sideY=side.scrollTop;
   side.innerHTML=aside;side.scrollTop=keep&&side.querySelector('.sy-net')?Math.min(sideY,20):0;
   const compact=matchMedia('(max-width: 740px)').matches;
   const detailButton=find('.studio-detail');
   if(detailButton)detailButton.setAttribute('aria-expanded',String(compact&&shell.classList.contains('show-detail')));
   const hit=side.querySelector('.sy-ls [aria-pressed=true]');
   if(hit)hit.parentElement.scrollTop=hit.offsetTop-hit.parentElement.clientHeight/2+15;
   a.scrollTop=oldY;a.scrollLeft=oldX;
   if(save)host.stash();
 }


 function locate(){
  const r=selected();
  if(state.page!=='rtl'){
    state.page='map';state.path=state.dim==='paths'?r.paths:r[state.dim]||'未標註';
    if(!group().byPath.has(state.path))state.path='';
  }
  draw();
  [...find('.sy-stage').querySelectorAll('[data-sys=pick]')].find(el=>el.dataset.key===state.id)?.scrollIntoView({block:'nearest',inline:'nearest'});
 }
 function choose(id,navigate=false){
   if(!data.byId.has(id)||id==='@top')return;
   state.id=id;state.link=state.net=state.channel=state.sigKey='';
   if(navigate&&state.page!=='links')locate();else draw(!navigate);
 }
 function showLink(l,s){
   if(!l)return;
   if(l.a==='@top'&&l.b==='@top'){host.toast('Top 內部的別名請至訊號運算頁核對。');return;}
   if(![l.a,l.b].includes(state.id))state.id=l.a==='@top'?l.b:l.a;
   if(!state.layers.includes(l.layer))state.layers.push(l.layer);
   const keep=state.page==='links';
   state.page='links';state.link=l.id;state.net=s?.name||'';state.sigKey=s?keyOf(s):'';state.channel=s?.channel||'';
   draw(keep);
   if(s) [...find('.sy-stage').querySelectorAll('[data-sys=link]')].find(el=>el.dataset.key===l.id)?.scrollIntoView({block:'nearest'});
 }
 function click(e){
   const el=e.target.closest('[data-sys],[data-bitnet]');if(!el)return;
   e.stopPropagation();hideResults();
   const {sys,key,bitnet}=el.dataset,r=selected(),l=r.edges.find(x=>x.id===state.link);
   if(bitnet!==undefined||sys==='bits'){
      const wrap=el.closest('[data-packed-id]'),id=wrap?.dataset.packedId||r.id,port=wrap?.dataset.packedPort||key;
      const range=el.dataset.portRange;
      for(const line of data.byId.get(id).edges){
        const s=line.signals.find(t=>(bitnet===undefined||t.name===bitnet||t.sourceNet===bitnet)&&
          ((t.to===id&&t.dst===port&&(!range||t.dstRange===range))||(t.from===id&&t.src===port&&(!range||t.srcRange===range))));
        if(s){state.id=id;showLink(line,s);return;}
      }
      host.toast('這個分支未配對到可追蹤的對端，請至接線表核對。');return;
   }
   switch(sys){
     case 'focus-group':state.hub=key;state.boundary='';draw();break;
     case 'root-open':{
        if(key==='t'){host.openSheet('top');return;}
        state.page='map';state.dim='paths';state.path=key[0]==='g'?key.slice(1):'';
        state.id=key[0]==='i'?key.slice(1):group().byPath.get(state.path)?.members[0]?.id||state.id;
        draw();break;
     }
     case 'boundary':{
       const [a,b]=JSON.parse(key);
       if(state.hub!==a&&state.hub!==b)state.hub=a==='t'?b:a;
       state.boundary=key;draw();break;
     }
     case 'focus-pair':{
        const line=data.links.links.find(t=>t.id===key);
        if(line)host.pair(line.a,line.b);
        break;
     }
     case 'detail':{
        if(matchMedia('(max-width:740px)').matches)shell.classList.add('show-detail');
        const line=data.links.links.find(t=>t.id===key);
        if(line){if(line.a!=='@top'||line.b!=='@top')state.id=line.a==='@top'?line.b:line.a;showLink(line);}
        break;
     }
     case 'page':{
       if(state.page==='flow'&&key!=='flow'){
         const id=host.flow.selectedInstance?.();
         if(id&&data.byId.has(id)&&id!==state.id){
           state.id=id;state.link=state.net=state.channel=state.sigKey='';
           state.hub='';state.boundary='';
         }
       }
       shell.classList.remove('show-detail');state.page=key;
       if(key==='map'&&state.path&&!group().byPath.get(state.path)?.members.includes(selected()))state.path='';
       draw();break;
     }
     case 'edit':edit();break;
     case 'bulk':bulk();break;
     case 'locate':locate();break;
     case 'layout':layout(key);break;
     case 'scope':{
       state.path=key;const n=group().byPath.get(key);
       if(!n.members.includes(r))state.id=n.members[0].id;
       draw();break;
     }
     case 'fold':{
       const fold=new Set(state.fold);
       const depth=key.split('/').length-(state.path?state.path.split('/').length:0);
       if(depth>=state.depth){
         for(const p of group().byPath.keys())if(p&&p!==key&&p.split('/').length===key.split('/').length)fold.add(p);
         state.depth=depth>=3?14:depth+1;fold.delete(key);
       }else if(fold.has(key))fold.delete(key);else fold.add(key);
       state.fold=[...fold];draw(true);break;
     }
     case 'link':showLink(r.edges.find(t=>t.id===key));break;
     case 'channel':state.channel=key;state.net=state.sigKey='';draw(true);break;
     case 'signal':{
         if(matchMedia('(max-width:740px)').matches)shell.classList.add('show-detail');
       const s=l.signals[Number(key)];state.net=s.name;state.sigKey=keyOf(s);draw(true);break;
     }
     case 'layer':{
       const set=new Set(state.layers);
       const types=[...new Set((state.page==='system'?data.links.links:r.edges).map(l=>l.layer))];
       if(key==='all'||(set.has(key)&&types.filter(t=>set.has(t)).length===1))state.layers=Object.keys(layers);
       else if(types.every(t=>set.has(t)))state.layers=[key];
       else{if(set.has(key))set.delete(key);else set.add(key);state.layers=[...set];}
       draw();break;
     }
     case 'result':{
       const [i,j]=key.split(':').map(Number),line=data.links.links[i];showLink(line,line.signals[j]);break;
     }
     case 'peer':{
       if(key==='@top'){host.openSheet('top');return;}
       trail.push({...state});if(trail.length>80)trail.shift();
       state.id=key;
       const row=el.previousElementSibling?.dataset.key;
       if(row)state.link=row;draw();break;
     }
     case 'back':if(trail.length){state=trail.pop();draw();}break;
     case 'back-info':state.page='map';locate();break;
     case 'pick':choose(key,!!el.closest('.sy-results'));break;
     case 'subnode':{
       const [id,path]=JSON.parse(key);state.page='rtl';choose(id);
       const node=[...find('.sy-stage').querySelectorAll('[data-rtl-node]')].find(e=>e.dataset.rtlNode===path);
       if(node){node.classList.add('sy-flash');node.scrollIntoView({block:'nearest'});}
       break;
     }
     case 'tree':find('.sy-stage').querySelectorAll('li details').forEach(el=>el.open=key==='open');break;
     case 'zoom':state.zoom=key==='0'?1:Math.max(.18,Math.min(2,Math.round((state.zoom+(key==='+'?.15:-.15))*100)/100));draw(true);break;
     case 'module':host.openSheet(key);break;
     case 'sheet':{const m=data.project.modules.find(m=>m.name===r.module);if(m)host.openSheet(m.id);else host.toast('找不到對應模組定義。');break;}
     case 'to-architecture':host.architecture(r.id);break;
     case 'table':host.table(r.id);break;
     case 'trace':{
       const s=l?.signals.find(t=>keyOf(t)===state.sigKey);if(s)host.inspect(s,key);break;
     }
     case 'fit':{
       const scene=find('.sy-stage'),s=find('svg.sys-art');if(!s)return;
       const box=s.viewBox.baseVal,dy=s.getBoundingClientRect().top-scene.getBoundingClientRect().top+scene.scrollTop;
       state.zoom=Math.min(1,Math.max(.18,Math.floor(Math.min((scene.clientWidth-34)/box.width,(scene.clientHeight-dy-12)/box.height)*100)/100));
       draw();break;
     }
     case 'slide':{
       const analysis=()=>root.WIUSlides.system({data,state,group:group().byPath.get(state.path)||group().tree,editable:host.editableHierarchy?.(),selected:r,link:l,layers,host});
       const artwork=find('svg.sys-art');if(!artwork)return analysis();
       return root.WIUSlides.openDrawing(new XMLSerializer().serializeToString(artwork),data.project.top,{kind:pages[state.page],download:host.download,toast:host.toast,analysis});
     }
     case 'copy':{
       const artwork=find('svg.sys-art');
       if(!artwork)return host.toast('目前沒有可複製的圖面');
       return root.WIUSlides.copyDrawing(new XMLSerializer().serializeToString(artwork),data.project.top,host.toast);
     }
     case 'png':
     case 'svg':{
       const svg=find('svg.sys-art')?.cloneNode(true);if(!svg){host.toast('尚無可匯出的圖面。');return;}
       svg.style.removeProperty('zoom');
       for(const g of svg.querySelectorAll('[data-sys]'))for(const attr of ['tabindex','role','data-key','data-sys'])g.removeAttribute(attr);
       if(sys==='png'){root.WIUSlides.png(new XMLSerializer().serializeToString(svg),data.project.top+'-'+state.page+'.png',host.download,host.toast);break;}
       host.download(data.project.top+'-'+(state.page==='links'?r.name:state.page==='system'?'system':state.dim)+'.svg',new XMLSerializer().serializeToString(svg),'image/svg+xml');break;
     }
     case 'report':{
       const {links,unlinked,stats}=data.links;
       const notes=links.flatMap(l=>l.issues.map(t=>label(l)+' · '+t)).concat(unlinked.map(t=>t.name+' · '+t.reason));
       host.openDialog('介面判讀範圍',`<div class="sy-form"><p>${fmt(stats.linkedNets)} / ${fmt(stats.nets)} 條線可追蹤，${fmt(stats.signals)} 筆端點路徑。多個 Load 會各列一筆。</p>
       <p>依名稱和方向辨識 AXI、APB、Ready/Valid。常數及空接獨立統計。複雜運算、無法配對的接腳需回接線表核對。完整性與協定行為請另行驗證。</p>
       <b>待核對項目 · ${notes.length}</b>${notes.slice(0,160).map(t=>`<div>${esc(t)}</div>`).join('')}${notes.length>160?'<p>先顯示前 160 項。</p>':''}</div>`);break;
     }
     case 'help':host.openDialog('系統架構使用方式',`<div class="sy-form"><b>1　先看整體</b><p>系統全圖沿實際接線顯示主要介面。點線可看接腳，點方塊可查看成員或進入內部。大型設計合併重複分組，可切回全部方塊。相鄰互連依功能路徑的首層整合連線。點兩端方塊切換中心，點連線展開方塊。階層圖可切換功能、時脈或 APR。點分組標題進入，點上方路徑返回。未設定功能路徑時，網站依重複模組或名稱提出分組建議。</p>
      <b>2　沿介面追線</b><p>搜尋線或點一顆方塊，選擇相連介面。在 AXI 可按 AW、W、B、AR、R 查每條訊號，再點「定位接線表」查看實際兩端。相同方塊可因不同介面重複顯示。</p>
      <b>3　記錄分工</b><p>按「設定」編輯路徑、角色、時脈、APR 與設計註記，或在階層圖按「批次分組」一次更新多顆方塊，Ctrl+S 儲存專案。這些註記不會產生新的 RTL 層級。</p>
      <b>4　核對 RTL</b><p>「RTL 結構」列出匯入來源的明確例化。Atlas 是通用介面骨架。可從首頁開啟「四層 RTL 範例」查看實際子模組。未執行合成、功能或 CDC 檢查。</p></div>`);break;
   }
 }
 return {mount,restore,snapshot};

}
const api={create,launcher,index};root.WIUSystemWorkspace=api;
})(globalThis);
