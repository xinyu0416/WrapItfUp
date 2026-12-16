(function(root){'use strict';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function rail(p,active,view,context={}){
 const query=(context.query||'').toLowerCase(),usage=context.usage||'all';
 const open=(key,search=false)=>root.WIUInteractionR124.disclosureOpen(context.disclosures,key,search)?' open':'';
 const U=root.WIUWorkspaceView||(typeof require==='function'?require('./workspace-ui'):null),icon=U.icon;
 const used=new Map(p.modules.map(m=>[m.name,[]]));
 for(const i of p.instances)used.get(i.module)?.push(i);
 const matches=name=>!query||name.toLowerCase().includes(query);
 const entries=p.modules.filter(m=>{
   const uses=used.get(m.name);
   return (usage==='all'||(usage==='used'?uses.length:!uses.length))&&(matches(m.name)||uses.some(i=>matches(i.name)));
 }).map(m=>{
   const uses=used.get(m.name),name=esc(m.name);
   return `<section class="wb-module-entry">
    <div class="wb-module-row">
     <button class="wb-module-open" aria-label="開啟模組定義 ${name}" title="${name} · 編輯共用介面" data-action="wb-open" data-id="${esc(m.id)}" ${view==='diagram'&&active===m.id?'aria-current="page"':''}><b>${name}</b></button>
     <button class="r121-add-instance" data-action="quick-instance" data-id="${name}" aria-label="將 ${name} 加入 Top" title="加入一顆實例">＋ Top</button>
     <button class="wb-module-remove" data-action="module-delete" data-id="${name}" aria-label="刪除模組定義 ${name}" title="移除定義與 ${uses.length} 顆實例，先檢視影響">×</button>
    </div>${uses.length?`<details class="wb-instance-list" data-module-instances="${esc(m.id)}" ${open('module:'+m.id,!!query)}>
     <summary>實例 · ${uses.length}</summary>
     <div>${uses.map(i=>`<div class="r119-instance-row"><button data-action="graph-locate-instance" data-id="${esc(i.id)}" title="在 Top 定位 ${esc(i.name)}">${esc(i.name)}</button><button data-action="h-in" data-id="${esc(i.id)}" title="進入 ${esc(i.name)} 內部" aria-label="進入 ${esc(i.name)} 內部">›</button><button data-action="pair-view" data-id="${esc(i.id)}" title="以 ${esc(i.name)} 為一端" aria-label="只看兩端 ${esc(i.name)}">${icon('focus')}</button><button data-action="instance-delete" data-id="${esc(i.id)}" aria-label="從 Top 移除 ${esc(i.name)}" title="只移除此實例">×</button></div>`).join('')}</div>
    </details>`:'<small class="wiu-unused">尚未加入 Top</small>'}
   </section>`;
 }).join('');
 const props=[['sources','來源檔案'],['modules','實例與參數覆寫'],['ports','Top 接腳設定'],['nets','內部接線'],['assigns','訊號運算 · '+p.assigns.length],['defines','Defines 組態'],['advanced','進階 org']];
 return `<div class="wiu-rail-content">
    <button data-action="group-view" class="wiu-rail-primary" ${view==='assembly'&&['system','groupGraph'].includes(context.tab)?'aria-current="page"':''}>${icon('block')}架構圖</button>
    <button data-action="wb-graph" class="wiu-rail-primary" ${view==='assembly'&&['graph','pairGraph','connections'].includes(context.tab)?'aria-current="page"':''} title="${esc(p.top)}">${icon('link')}Top 接線</button>
    <button data-action="wb-open" class="wiu-rail-primary" data-id="top" ${view==='diagram'&&active==='top'?'aria-current="page"':''}>${icon('top')}Top 對外接腳</button>
    <div class="wiu-section">子模組定義 <span>${p.modules.length}</span></div>
    <button class="wiu-create" data-action="wb-add" aria-label="新增子模組定義">${icon('add')}新增子模組</button>
    <button class="wiu-import" data-action="import-rtl">${icon('download')}匯入 RTL</button>
    ${p.modules.length||query?`<div class="r119-side-filter"><input type="search" id="r119-rail-search" value="${esc(context.query||'')}" placeholder="搜尋模組 / 實例" aria-label="搜尋模組與 instance"><select id="r119-rail-usage" aria-label="模組使用篩選">${[['all','全部'],['used','已使用'],['unused','未使用']].map(([id,label])=>`<option value="${id}" ${usage===id?'selected':''}>${label}</option>`).join('')}</select></div>`:''}
    ${entries||(p.modules.length?'<p>沒有符合的模組</p>':'<p>可先建立介面或匯入 RTL</p>')}
    <details class="r69-design-settings" data-rail-disclosure="design"${open('design')}><summary>設計資料</summary>${props.map(([id,t])=>`<button data-tab="${id}">${t}</button>`).join('')}</details>
    ${p.workbook.recovered.length?`<details class="wb-recovered" data-rail-disclosure="recovered"${open('recovered')}><summary>舊版保留圖面 · ${p.workbook.recovered.length}</summary>${p.workbook.recovered.map(x=>`<button data-action="wb-recovered" data-id="${esc(x.id)}">${esc(x.label)}</button>`).join('')}</details>`:''}
   </div>`;
}
function home(p,context={}){
 const exists=p.modules.length||p.nets.length||p.instances.length;
 const icon=path=>`<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
 const action=(key,label,path,primary=false)=>`<button type="button" class="wiu-start-action${primary?' a-primary':''}" data-action="${key}">${icon(path)}<span>${label}</span>${icon('M9 6l6 6-6 6')}</button>`;
 return `<main class="wiu-start">
   <section class="wiu-start-project" aria-label="專案">
     <h1>開始設計</h1>
     <p>規劃系統架構，追蹤介面與接線，匯出 RTL。</p>
     ${exists?action('wb-graph',context.example?'繼續完整範本':'繼續 '+esc(p.top),'M4 4h7v6H4zM13 14h7v6h-7zM11 7h5v7',true):''}
     ${action(exists?'ux-new':'wb-start-design','建立設計','M5 12h14M12 5v14',!exists)}
     ${action('import-rtl','匯入 RTL','M8 7l-5 5 5 5m8-10 5 5-5 5m-2-14-4 18')}
     ${action('load','開啟專案或圖檔','M3 18V5h7l3 3h8v3M3 19l3-8h16l-3 8H3z')}
   </section>
   <section class="wiu-start-practice" aria-label="接線練習">
     ${root.WIUSystemWorkspace.launcher()}
     <button type="button" data-action="first-wire" class="wiu-start-try" aria-label="試接一條線">
       <svg viewBox="0 0 420 170" aria-hidden="true" class="wiu-start-preview">
         <g stroke="#466077" stroke-width="1.5" fill="white">
           <rect x="12" y="15" width="132" height="140" rx="5"/>
           <rect x="276" y="15" width="132" height="140" rx="5"/>
         </g>
         <path fill="#e9f0f7" d="M13 20Q13 16 17 16H139Q143 16 143 20V51H13ZM277 20Q277 16 281 16H403Q407 16 407 20V51H277Z"/>
         <g font-family="Consolas,monospace" font-size="14" fill="#21394f">
           <g font-weight="700" font-size="16" text-anchor="middle"><text x="78" y="39">tx_inst</text><text x="342" y="39">rx_inst</text></g>
           <g text-anchor="end"><text x="124" y="79">data</text><text x="124" y="109">valid</text><text x="124" y="139">ready</text></g>
           <text x="296" y="79">data</text><text x="296" y="109">valid</text><text x="296" y="139">ready</text>
           <text x="210" y="63" font-size="12" text-anchor="middle" fill="#995713">32 bit</text>
         </g>
         <path stroke="#ad620e" stroke-width="2" stroke-dasharray="5 5" d="M154 74h113"/>
         <g stroke="#ad620e" stroke-width="2" fill="#fff3d8"><circle cx="144" cy="74" r="7"/><circle cx="276" cy="74" r="7"/></g>
         <g fill="#006e66"><path d="M144 103h114v2H144zm115-3 8 4-8 4z"/><circle cx="144" cy="104" r="4.6"/><circle cx="276" cy="104" r="4.6"/></g>
         <g fill="#365c80"><path d="M162 133h114v2H162zm-1-3-8 4 8 4z"/><circle cx="144" cy="134" r="4.6"/><circle cx="276" cy="134" r="4.6"/></g>
       </svg>
       <span class="wiu-start-cta">試接一條線 ${icon('M3 12h18m-7-7 7 7-7 7')}</span>
       <span class="wiu-start-help">練習連接兩端的 data 接腳，保留原本的草稿。</span>
     </button>
     <div class="r149-samples"><button type="button" class="wiu-start-sample" data-action="demo">開啟完整範本 ${icon('M9 6l6 6-6 6')}</button><details class="r69-menu sample-list"><summary>更多範例</summary><div><button type="button" class="wiu-start-sample" data-action="tree-example">四埠子圖練習</button><button type="button" class="wiu-start-sample" data-action="rtl-example">四層 RTL 範例</button><button type="button" class="wiu-start-sample" data-action="nic-example" title="14 條平行路徑, 每路 6 級, 3,619 個接腳. 在獨立練習中開啟."><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" aria-hidden="true"><rect x="2" y="7" width="4" height="6" rx="1"/><rect x="14" y="2" width="4" height="5" rx="1"/><rect x="14" y="13" width="4" height="5" rx="1"/><path d="M6 10h4M14 4.5h-4v11h4"/></svg>大型範例 · 86 顆實例</button></div></details></div>
   </section>
 </main>`;
}
function connectionStatus(ends,start,connectMode=false,pendingRouting=false,hint='',instances=0){if(!hint&&instances&&!connectMode&&!start){const n=ends.reduce((count,e)=>count+Number(!e.top&&e.expr==null),0);if(n)hint=instances+' 顆實例 · '+n+' 個待接　點兩個圓點接線, 或從同名建議核對來源';}
 const chosen=ends.find(e=>e.key===start);
 const tools=chosen?(chosen.top?'<button data-action="net-inspect" data-id="'+esc(chosen.net.id)+'">查看接線</button>':'<button data-action="pin-connect" data-id="'+esc(chosen.key)+'">常數／留空／接線設定</button>'+(chosen.expr!=null?'<button data-action="graph-disconnect" data-id="'+esc(chosen.key)+'">移除接線</button>':'')):'';
 const tip=chosen?'<b>'+esc(chosen.label)+'</b>　點終點接線 · 再點起點或按 Esc 取消':connectMode?'點兩個 pad 連續接線 · 點線追蹤，F2 改 net 名稱 · 雙擊線段加標籤':'雙擊方塊標題進入內部 · 點 pad 接線 · 點線追蹤，F2 改名';
 return '<span class="r87-canvas-tip">'+(!chosen&&!connectMode&&hint?esc(hint):tip)+'</span>'+tools+(chosen?'<button data-action="wb-pin-cancel">取消</button>':'')+'<div class="r86-net-status" data-net-focus-status hidden></div>'+(pendingRouting?'<span class="r108-routing-status">接線變更待整理 <button type="button" data-action="graph-repair-jumps">整理接線</button></span>':'');
}
function drawing(p,start,options={}){
 const S=root.WIUDiagramStyle,source=options.scene||root.WIUTopScene.create(p);
 // Use only this revision's endpoint paths. No unverified labels or route
 // handles. The preview class and progress message distinguish temporary paths.
 const scene=source.previewOnly?{...source,items:source.items.filter(i=>!/^(wire-|net-label|segment-label)/.test(i.role||'')),labels:[]}:source,style=scene.style,G=root.WIUGraphWiring,ends=G.endpoints(p),chosen=ends.find(e=>e.key===start),overlay=[];
 const viewport=options.viewport,detail=!viewport?.overview,visible=(x,y,w,h)=>!viewport||root.WIUSceneViewport.intersects({x,y,width:w,height:h},viewport);
 const box=(x,y,w,h)=>'style="left:'+x+'px;top:'+y+'px;width:'+w+'px;height:'+h+'px"';
 const blocksById=new Map(scene.placed.map(b=>[b.instance.id,b]));
 const endClass=e=>e.key===start?' is-selected':chosen?(G.compatibility(chosen,e)?' is-incompatible':' is-compatible'):'';
 for(const b of scene.placed)overlay.push('<article class="wb-block r82-block-hit" data-instance="'+esc(b.instance.id)+'" '+box(b.x,b.y,b.width,b.height)+'><header><button type="button" class="r107-block-title" data-action="graph-select-instance" data-graph-drag="'+esc(b.instance.id)+'" data-id="'+esc(b.instance.id)+'" aria-pressed="false" title="'+esc(b.instance.name)+' · 雙擊或 Enter 進入內部" data-full-name="'+esc(b.instance.name)+'" data-arch-width="'+b.width+'" aria-label="選取 '+esc(b.instance.name)+'，雙擊或 Enter 進入內部，拖曳移動，Alt＋方向鍵微調"><span class="wiu-instance-name"></span></button><\/header><\/article>');
 for(const side of detail?['left','right']:[]){
  const frame=scene.viewFrame||{x:0,width:scene.width};
  const x=side==='left'?frame.x:scene.topBoundary.right-10,w=side==='left'?scene.topBoundary.left+10-x:frame.x+frame.width-x;
  overlay.push('<section class="r82-top-drop" data-top-drop-side="'+side+'" '+box(x,80,w,scene.height-100)+'>');
  for(const e of ends.filter(e=>e.top)){const pt=scene.points[e.key];if(!pt||pt.outerSide!==side||!visible(x,pt.y-16,w,32))continue;const px=pt.x-x;
   overlay.push('<div class="r82-top-row" data-top-index="'+pt.index+'" '+box(0,pt.y-80-15,w,30)+'><button class="r82-pin-hit'+endClass(e)+'" data-action="wb-pin" data-graph-copy-pin="'+esc(e.key)+'" data-id="'+esc(e.key)+'" aria-label="'+esc(e.label)+'" aria-pressed="'+(e.key===start)+'" '+box(side==='left'?25:0,0,w-25,30)+' title="'+esc(e.label+' · 點名稱選取整個訊號；Ctrl 加選，Ctrl+C 複製')+'"><\/button><button class="r82-top-grip" data-top-drag="'+esc(e.net.id)+'" aria-label="拖曳 '+esc(e.net.name)+'" '+box(side==='left'?0:w-24,0,24,30)+'>⠿<\/button><button class="r82-top-flip" data-action="graph-port-step" data-id="'+esc(e.net.id)+'" data-step="flip" aria-label="換側 '+esc(e.net.name)+'" '+box(side==='left'?24:w-48,0,24,30)+'>⇄<\/button><\/div>');
  }overlay.push('<\/section>');
 }
 for(const e of detail?ends.filter(e=>!e.top):[]){const pt=scene.points[e.key];if(!pt||pt.row?.compact)continue;const b=blocksById.get(e.instance?.id||e.instance),half=b.width/2-20;if(!visible(b.x,b.shape==='bar'?b.y+pt.row.labelY-12:pt.y-15,b.width,30))continue;
  overlay.push('<button class="r82-pin-hit'+endClass(e)+'" data-action="wb-pin" data-graph-copy-pin="'+esc(e.key)+'" data-id="'+esc(e.key)+'" aria-label="'+esc(e.label)+'" aria-pressed="'+(e.key===start)+'" title="'+esc(e.label+' · 點名稱選取整個訊號；Ctrl 加選，Ctrl+C 複製 · '+(e.expr==null?'未設定':e.expr||'NC'))+'" '+(b.shape==='bar'?box(pt.x-Math.min(220,half),b.y+pt.row.labelY-12,Math.min(220,half),24):box(pt.side==='left'?pt.x-9:pt.x-half,pt.y-13,half+9,27))+'><\/button>');
 }
 for(const b of scene.placed.filter(b=>b.shape==='bar'))for(const g of b.barGroups){const gy=g.side==='top'?b.y+b.headerHeight-15:b.y+b.height-b.detailHeight-7;
  overlay.push('<button type="button" class="r128-bar-group" data-action="bar-group-toggle" data-id="'+esc(b.instance.id)+'" data-group="'+esc(g.key)+'" aria-expanded="'+!g.compact+'" title="展開／收合訊號名稱；實際接線保持獨立" '+box(b.x+g.x,gy,g.labelWidth+4,26)+'>'+esc(g.name)+' · '+g.members.length+' '+(g.compact?'＋':'−')+'</button>');
 }
 for(const e of detail?ends:[]){
  const pt=scene.points[e.key];if(!pt||!visible(pt.padX-12,(pt.padY??pt.y)-12,24,24))continue;
  overlay.push('<button type="button" class="r82-pin-hit r108-pad-hit'+endClass(e)+'" data-action="wb-pin" data-graph-wire-pad data-id="'+esc(e.key)+'" aria-label="從 '+esc(e.label)+' 的 pad 接線" aria-pressed="'+(e.key===start)+'" title="點 pad 開始接線，再點另一個 pad 完成 · Ctrl 加選追蹤" '+box(pt.padX-12,(pt.padY??pt.y)-12,24,24)+'></button>');
 }
 for(const t of scene.labels.filter(x=>x.primary&&((detail&&visible(x.x,x.y,x.width,x.height))||options.keepNets?.has(x.net))))overlay.push('<input class="r82-wire-label" readonly aria-label="編輯 net '+esc(t.net)+'，點擊直接編輯名稱" data-wire-name="'+esc(t.net)+'" value="'+esc(t.text)+'" spellcheck="false" title="點擊編輯線名 · Ctrl 點選追蹤 · Enter 套用 · Esc 取消" '+box(t.x,t.y,t.width,t.height)+'/>');
 for(const t of scene.items)if(t.role==='segment-label'&&visible(t.x,t.y,t.width,t.height))overlay.push('<button type="button" class="r136-branch-hit" data-branch-label="'+esc(t.labelId)+'" aria-label="編輯線段標籤 '+esc(t.text)+'" title="'+esc(t.text)+' · 點擊編輯" '+box(t.x-4,t.y-2,t.width+8,t.height+4)+'></button>');
 // Route handles move only diagram waypoints; no electrical/RTL connection changes.
 for(const e of detail&&!scene.previewOnly&&style.editWireRoutes?scene.edges:[]){const h=e.handle;if(!visible(h.x-8,h.y-8,16,16))continue;
  overlay.push('<button class="r85-bend-handle" data-wire-route="'+esc(e.routeKey)+'" aria-label="拖曳 '+esc(e.net)+' 的接線轉折點；方向鍵可微調" title="拖曳這裡修改線的走向；若穿過 block 則保留自動路由" '+box(h.x-8,h.y-8,16,16)+'>◇<\/button>');
 }

 // Enlarge short pin names only within a free column. This CSS hint is
 // restricted to the screen overlay and never changes saved geometry.
 const limits=new Map();
 if(detail&&ends.length<=80){
  for(const b of scene.placed){
   if(b.shape==='bar'||!b.columns)continue;
   for(const side of ['left','right'])for(const row of b.columns[side]||[]){
    if(!row?.port||row.comment?.length)continue;
    const name=row.port.name;
    if(!/^[A-Za-z0-9_]{1,12}$/.test(name))continue;
    const cap=Math.floor((b.width/2-44)/name.length);
    if(cap>16)limits.set(b.instance.id+'::'+name,Math.min(28,cap));
   }
  }
  for(const e of ends)if(e.top&&!e.net.comment&&/^[A-Za-z0-9_]{1,8}$/.test(e.net.name))limits.set(e.key,26);
 }
 return root.WIUTopScene.svg(scene,{viewport,pinCaps:limits})+overlay.join('');
}
function geometryCount(scene){
 return (scene.crossingSummary?.overlaps||0)+(scene.crossingSummary?.unresolved||0)+
   (scene.routeQualityR98?.summary?.parallelSpacing?.count||0)+(scene.routeQualityR98?.summary?.finalInvalid||0);
}
function graph(p,start,options={}){
 const S=root.WIUDiagramStyle,source=options.scene||root.WIUTopScene.create(p);
 const scene=source,style=scene.style,G=root.WIUGraphWiring,ends=G.endpoints(p);
 const box=(x,y,w,h)=>'style="left:'+x+'px;top:'+y+'px;width:'+w+'px;height:'+h+'px"';
 const unique=[...new Map(scene.groups.map(g=>[g.key,g])).values()];
 const groupHelper=root.WIUGroupFocusR100;
 const groupOptions='<label class="r100-group-picker">追蹤 Group <select data-graph-group-picker aria-label="選擇需要追蹤的 Group"><option value="">全部訊號</option><option data-multi-group hidden disabled value="__multiple__"></option>'+unique.map(g=>'<option value="'+esc(g.key)+'">'+esc((g.instanceName||'Top')+' / '+g.name+' ('+(groupHelper.forKey(scene,g.key,p)?.nets.length||0)+')')+'<\/option>').join('')+'<\/select><\/label>';
 const groupPanel=options.groups?'<aside class="r82-groups"><div><b>群組顏色<\/b><button data-action="graph-groups" aria-label="收合群組">×<\/button><\/div><p>本張 Top 統一使用 '+style.group+'。每個群組可獨立配色。<\/p>'+unique.map(g=>'<div class="r100-group-row"><button type="button" data-graph-group-select="'+esc(g.key)+'" class="r100-group-select" aria-label="追蹤 Group '+esc(g.name)+'" aria-pressed="false">追蹤 · '+(groupHelper.forKey(scene,g.key,p)?.nets.length||0)+' net<\/button><label><input type="color" data-group-color="'+esc(g.key)+'" value="'+esc(style.colors[g.key]||g.color)+'" aria-label="'+esc(g.name)+' 顏色"><span><b>'+esc(g.name)+'<\/b><small>'+esc(g.moduleId==='top'?'Top':g.instanceName||p.modules.find(m=>m.id===g.moduleId)?.name||'')+' · '+esc(g.side||'')+'<\/small><small>'+esc(g.members.join(' · '))+'<\/small><\/span><\/label><\/div>').join('')+'<button data-action="graph-colors-reset">恢復模組群組色<\/button><\/aside>':'';
 const catalog=root.WIUExperience||(typeof require==='function'?require('./assembly-experience'):null),btn=catalog.commandButton;
 const menu=(label,body,id)=>'<details class="r69-menu"'+(id?' id="'+id+'"':'')+'><summary>'+label+'</summary><div>'+body+'</div></details>';
 const styleSelect='<label>群組樣式 <select data-top-style="group" aria-label="Top 群組樣式">'+S.styles.map(([id,name])=>'<option value="'+id+'" '+(style.group===id?'selected':'')+'>'+id+' · '+name+'</option>').join('')+'</select></label>';
 const connect=(ends.some(e=>!e.top&&e.expr==null)&&!root.WIUFirstWire?.hint(p)?'<button type="button" data-action="suggest" title="核對同名接腳與時脈域">同名建議</button>':'')+btn('graph-connect-mode',{pressed:!!options.connectMode,label:options.connectMode?'連續接線：開':'連續接線',title:'開啟後可依序點起點與終點；Esc 取消目前接線'});
 const instanceSelect=`<label class="r95-picker">選擇實例 <select id="r95-instance-select">${p.instances.map(i=>`<option value="${esc(i.id)}">${esc(i.name)}</option>`).join('')}</select></label>`;
 const appearance='<strong>圖面外觀</strong>'+styleSelect+btn('graph-groups',{pressed:!!options.groups})+
   btn('graph-labels',{pressed:style.showWireNames,label:style.showWireNames?'線名：顯示':'線名：隱藏'})+
   btn('graph-route',{pressed:style.route==='curve',label:style.route==='curve'?'⌁ 曲線':'⌐ 智慧直角'})+
   btn('graph-monochrome',{pressed:style.monochrome});
 const layout=menu('圖面設定','<strong>排列與走線</strong>'+'<button data-action="layout-scope">整理指定 Block…</button><button data-action="layout-lock">鎖定／解鎖選取 Block</button>'+'<strong class="r118-menu-section">檢查與手動調整</strong>'+btn('graph-crossing-review')+btn('graph-wire-edit',{pressed:style.editWireRoutes,label:style.editWireRoutes?'完成手動走線':'調整走線'})+'<strong class="r118-menu-section">自動整理 · 可復原</strong>'+btn('graph-arrange',{title:'重新排列 Block 與 Top ports；不改 RTL 接線'})+btn('graph-repair-jumps',{title:'保留手動線與鎖定 Block，需要時擴大走線空間'})+'<button data-action="graph-repair-fine">精細局部修復（較慢）</button>'+btn('graph-optimize',{title:'重新計算整張圖的走線；手動路徑將被取代'})+appearance, 'r107-graph-layout');
 const U=root.WIUWorkspaceView||(typeof require==='function'?require('./workspace-ui'):null);
 const toolbar=U.graphToolbar({add:btn('graph-add',{label:'＋ 加入實例'}),connect,groupOptions,layout,multi:options.multi,instanceSelect,routingStatus:options.routingStatus});
 const status=connectionStatus(ends,start,!!options.connectMode,scene.pendingRouting,root.WIUFirstWire?.hint(p),p.instances.length);
 return toolbar+
 '<div class="r81-canvas-stage"><div class="wb-canvas-scroll" tabindex="0" aria-label="Top 接線畫布"><div class="wb-canvas r82-scene'+(scene.previewOnly?' is-routing':'')+(style.editWireRoutes?' r85-route-editing':'')+(options.connectMode?' r89-connect-mode':'')+'" data-render-window="'+esc(JSON.stringify(options.viewport||null))+'" data-graph-width="'+scene.width+'" data-graph-focus-x="'+(scene.placed[0]?.x||scene.width/2)+'" data-graph-focus-y="'+(scene.placed[0]?.y||scene.height/2)+'" '+box(0,0,scene.width,scene.height)+'>'+drawing(p,start,{...options,scene})+'<\/div><\/div>'+groupPanel+'<\/div>'+
 `<footer class="r81-canvas-footer wiu-status">
   <div class="wb-connect-bar r82-status" role="status">${status}</div>
   ${geometryCount(scene)&&!scene.previewOnly?`<button type="button" class="wiu-geometry" data-action="graph-crossing-review" title="檢視線距、避障與跳線，不影響 RTL 匯出">圖面品質</button><button type="button" data-action="graph-repair-jumps">修復預覽</button>`:''}
   <div class="r77-zoom-bar">
    <button data-action="graph-fullscreen" data-fullscreen-exit ${root.document?.fullscreenElement||options.focus?'':'hidden'}>離開全螢幕</button>
    <button data-action="graph-zoom" data-zoom="out" aria-label="縮小接線圖">−</button>
    <button data-action="graph-zoom" data-zoom="1" title="原始大小"><span data-graph-zoom-label></span></button>
    <button data-action="graph-zoom" data-zoom="in" aria-label="放大接線圖">＋</button>
    <button data-action="graph-zoom" data-zoom="all" title="顯示所有方塊與接腳">完整圖</button>
    <details class="r69-menu"><summary>縮放</summary><div><button data-action="graph-zoom" data-zoom="selection" data-r121-locate="graph">定位選取</button><button data-action="graph-zoom" data-zoom="width">符合寬度</button><button data-action="graph-zoom" data-zoom="fit">適合閱讀</button><button data-action="graph-zoom" data-zoom="back">上一個視野</button><p>滾輪縮放, 空白鍵拖移, F5 展示</p><p>${p.instances.length} 個實例 · ${scene.routingMode==='manual'?'手動排版':scene.autoSize?.active?'已自動調整圖面':'自動排版'}</p></div></details>
   </div></footer>`;
}

root.WIUWorkbookView={rail,home,graph,geometryCount,drawing,connectionStatus};
})(typeof globalThis!=='undefined'?globalThis:this);
