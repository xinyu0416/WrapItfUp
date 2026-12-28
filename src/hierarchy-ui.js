(function(root){
  'use strict';
  const H=root.WIUHierarchy;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function pathBar(root,path){
    const {names,m}=H.resolve(root,path),count=H.uses(root,m.id).length;
    return `<nav class="h-path" aria-label="目前方塊路徑">
      <button data-action="h-up" title="回上層">↑ 上層</button>
      <div>${names.map((name,i)=>i===path.length?`<strong>${esc(name)}</strong>`:`<button data-action="h-to" data-depth="${i}">${esc(name)}</button> › `).join('')}</div>
      <button data-action="h-uses">${esc(m.name)} · ${count>1?'共用 × '+count:'1 個方塊'}</button>
    </nav>`;
  }
  function children(p,local){
    const rows=local.instances.filter(i=>H.body(p,H.definition(p,i)?.id));
    if(!rows.length)return '';
    return `<div class="h-children"><strong>進入子圖</strong>${rows.map(i=>`<button data-action="h-in" data-id="${esc(i.id)}" title="進入 ${esc(i.name)}"><b>${esc(i.name)}</b><small>${esc(i.module)}</small><span>›</span></button>`).join('')}</div>`;
  }
  function header(full,path,h,practice,errors,drawing=''){
    return `<div class="r118-header-main wiu-main h-head">
      <button class="wiu-symbol" data-action="rail-toggle" title="模組列表">${root.WIUWorkspaceView.icon('panel')}</button>
      ${pathBar(full,path)}
      <div class="r118-history" data-universal-history>${['undo','redo'].map((k,i)=>`<button data-action="${k}" title="${esc(h[k]?.label||(i?'重做':'復原'))}" ${h[k]?'':'disabled'}>${root.WIUWorkspaceView.icon(k)}</button>`).join('')}</div>
      <div class="r69-global-tools">${root.WIUWorkspaceView.finder()}
        <button data-action="h-report" class="h-report">${errors?'全案 '+errors+' 錯誤':'檢查全案'}</button>
        <button data-action="${practice?'wb-practice-save':'save'}" class="wiu-save" title="下載完整工作簿">${practice?'另存專案':'儲存'}</button>
        <details class="r69-menu wiu-output-menu"><summary>匯出</summary><div>${drawing}<button data-tab="bundle">RTL · 全部階層</button><details class="more-menu169"><summary>進階</summary><div>${drawing?'<button data-action="view-output" data-output="vbs">Visio · VBS</button><button data-action="view-output" data-output="slide">簡報 16:9</button>':''}<button data-action="view-output" data-output="visioAll">Visio · 全部階層 (.vsdx)</button>${drawing?root.WIUWorkspaceView.pictureVisio(true):''}<button data-action="atlas-vbs">接線圖 VBS · 全部階層</button></div></details></div></details>
      </div></div>`;
  }
  function rail(p,local,nav=''){
    const used=new Set(local.instances.map(i=>i.module));
    return `<div class="wiu-rail-content h-rail">${nav}
      <details class="modules169" data-rail-disclosure="modules"><summary title="本層模組">模組 <span>${used.size}</span></summary>
      <div class="h-rows"><strong>本層方塊 · ${local.instances.length}</strong>
      ${local.instances.map(i=>`<div class="h-inst">
        <button data-action="graph-locate-instance" data-id="${esc(i.id)}"><b>${esc(i.name)}</b><small>${esc(i.module)}</small></button>
        <button data-action="h-in" data-id="${esc(i.id)}" title="${H.body(p,H.definition(p,i)?.id)?'進入內部':'查看介面與建立子圖'}">${H.body(p,H.definition(p,i)?.id)?'進入':H.external(H.definition(p,i)||{})?'RTL':'建立'}</button>
      </div>`).join('')}
      </div>
      <div class="h-rows"><strong>本層設計</strong>
      <button data-tab="nets">內部接線 · ${local.nets.filter(n=>n.direction==='wire').length}</button>
      <button data-tab="assigns">訊號運算 · ${local.assigns.length}</button></div>
      <div class="h-rows"><strong>模組定義</strong><button data-action="h-add">＋ 加入方塊</button><button data-action="wb-add">＋ 新增子模組</button>
      ${local.modules.filter(m=>used.has(m.name)).map(m=>`<button data-action="wb-open" data-id="${esc(m.id)}">${esc(m.name)} <small>介面</small></button>`).join('')}</div></details></div>`;
  }
  const pathList=paths=>'<ul class="h-uses">'+paths.map(x=>'<li>'+x.names.map(esc).join('　›　')+'</li>').join('')+'</ul>';
  function impact(before,after,paths,errors){
    const val=x=>x==null?'未設定':x===''?'NC':x;
    const lines=[];
    const compare=(a,b,key,label,value)=>{
      const old=new Map(a.map(x=>[key(x),x])),next=new Map(b.map(x=>[key(x),x]));
      for(const id of new Set([...old.keys(),...next.keys()])){
        const left=old.get(id),right=next.get(id),from=left?value(left):'—',to=right?value(right):'—';
        if(from!==to)lines.push([label(right||left),from,to]);
      }
    };
    compare(before.instances,after.instances,i=>i.id,i=>'方塊',i=>i.module+' '+i.name+' '+JSON.stringify(i.parameters||{}));
    compare(before.nets,after.nets,n=>n.id,n=>n.direction==='wire'?'內部線':'邊界接腳',n=>[n.direction,n.range,n.name].filter(Boolean).join(' '));
    compare(before.connections,after.connections,c=>JSON.stringify([c.instance,c.port]),c=>
      (after.instances.find(i=>i.id===c.instance)||before.instances.find(i=>i.id===c.instance))?.name+'.'+c.port,c=>val(c.expr));
    compare(before.assigns,after.assigns,a=>a.id,()=> 'assign',a=>a.target+' = '+a.expr);
    return `<div class="h-review"><p>${esc(after.top)} 的修改會套用到下列 ${paths.length} 條路徑。取消會保留原接線。</p>
      ${pathList(paths)}
      ${lines.length?`<table><thead><tr><th>項目</th><th>原本</th><th>修改後</th></tr></thead><tbody>${lines.map(line=>'<tr>'+line.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')}</tbody></table>`:''}
      ${errors.length?`<p class="a-note a-warn">套用後仍有 ${errors.length} 個錯誤。可以儲存草稿，修正前暫停匯出整份 RTL。</p><p>${esc(errors[0].message)}</p>`:''}</div>`;
  }
  function summary(p,r){
    const errors=r.problems.filter(i=>i.severity==='error'),black=r.leaves.filter(m=>!H.external(m));
    const warnings=r.problems.filter(i=>i.severity!=='error');
    const list=issues=>issues.map(i=>`<button class="h-issue" data-action="h-location" data-path="${esc(JSON.stringify(i.path))}" data-ref="${esc(JSON.stringify(i.ref||{}))}">${esc(i.message)} ›</button>`).join('');
    return `<section class="h-summary">
      <p><b>${esc(p.top)}</b> · ${r.ordered.length} 個結構模組 · ${r.scopes.length} 條子圖路徑 · ${errors.length} 個錯誤</p>
      ${errors.length?'<p class="a-note a-warn">點錯誤可進入對應層。修正後才能匯出完整 RTL。</p>'+list(errors):
      '<p>依相依順序輸出 RTL 和 files.f。共用模組只產生一次。</p>'}
      ${black.length?`<p class="a-note a-warn">${black.length} 個黑盒只附介面骨架，功能模擬須補上 RTL。${black.map(m=>esc(m.name)).join('、')}</p>`:''}
      <div class="h-files">${r.ordered.map(q=>`<div><b>${esc(q.top)}.v</b> <small>${q.instances.length} 顆方塊</small></div>`).join('')}</div>
      ${warnings.length?`<details><summary>${warnings.length} 項提醒</summary>${list(warnings)}</details>`:''}
      <p>單層輸出只包含目前的模組。</p>
      <button data-action="atlas-vbs" class="r155-atlas">多頁 Visio · 全部階層</button> <button data-action="h-level" data-kind="v">本層 RTL</button> <button data-action="h-level" data-kind="org">本層 org</button>
      </section>`;
  }
  root.WIUHierarchyUI={children,header,rail,impact,summary,pathList};
})(window);
