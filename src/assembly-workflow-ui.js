(function(root){
'use strict';

 // A pending binding blocks a normal Top without implying a wiring defect.
 // Preserve the original target-specific validation and generation gates.
 root.WIUCheckDisplay={
   counts(list) {
     let errors=0,pending=0,warnings=0;
     for(const i of list)if(i.code==='SKETCH_LINK'&&i.severity==='warning')pending+=i.count||1;else if(i.severity==='warning')warnings++;else if(i.code==='UNCONFIGURED_PIN')pending++;else errors++;
     return {errors,pending,warnings,text:errors+' 錯誤 · '+pending+' 待接 · '+warnings+' 提醒'};
   },
   message(i){
     const wiring=root.WIUWorkflowR119?.wiringMessage?.(i);if(wiring)return wiring;
     const s=String(i.message||i.reason||i);
     switch(i.code){
       case 'OPEN_INPUT': return s.replace(' is intentionally open; verify the floating input is intended',' 輸入刻意浮接 (NC), 請確認電路允許浮接.');
       case 'UNUSED_DRIVER': return s.replace(/^Internal net (.+) has no sinks$/, '內部線 $1 有驅動, 沒有負載.');
       case 'UNCONFIGURED_PIN':return s.replace('Set a connection or explicit open for ','待接 · ');
       case 'MULTIPLE_DRIVERS':return s.replace(' driven by ',' 多重驅動 · ').replace(' and ',' / ');
       case 'NO_INSTANCES':return 'Top 沒有子模組方塊. 外部 gen_top 可能需要 -noinst.';
       case 'UNUSED_NET':return s.replace(/^Unused /,'未使用的 ');
       default:return s;
     }
   },
   driverButtons(issue,escape){
     if(issue.code!=='MULTIPLE_DRIVERS'||!issue.ref?.drivers?.length)return '';
     const buttons=issue.ref.drivers.map(d=>{
       if(d.type==='connection'||d.type==='assign')return '<button type="button" data-action="repair-driver" data-kind="'+d.type+'" data-id="'+escape(d.id)+'" data-net-id="'+escape(issue.ref.id)+'">修改 '+escape(d.owner)+'</button>';
       return '<button type="button" data-action="issue-locate" data-ref="'+escape(JSON.stringify({type:'net',id:issue.ref.id,field:'direction'}))+'">檢查 '+escape(d.owner)+'</button>';
     });
     return '<div class="wiu-driver-actions">'+[...new Set(buttons)].join('')+'</div>';
   }
 };
 root.WIUWorkflowPanel=function(h){
  const F=root.WIUFlow,B=root.WIUBundle,K=root.WIUCompany,C=root.WIUCore,A=root.WIUActions,D=root.WIUDefines,P=root.WIUParser,esc=h.esc;
  const $=s=>h.dialog.querySelector(s),$$=s=>[...h.dialog.querySelectorAll(s)];
  const errors=xs=>(xs||[]).map(x=>'<div class="a-note a-warn">'+esc(x.message||x.reason||x)+'<\/div>').join('');
  const get=()=>h.getProject();
  // The clipboard bytes always originate from the original file text, never
  // from the dialog DOM. <textarea> is for human inspection/manual fallback only.
  let previewSource=null,previewHash=null,deliveryPurpose='rtl',previewFiles=[],previewApply=null;
  function shellQuote(value){return "'"+String(value).replaceAll("'","'\"'\"'")+"'";}
  function displayPreviewStatus(message,failed=false){const el=$('#r85-preview-status');if(el){el.textContent=message;el.classList.toggle('r85-invalid-status',failed);}}
  async function showFilePreview(f,collection=null,apply=null){
    const filter=collection===previewFiles?$('#r119-file-search')?.value||'':'';
    previewFiles=collection||[f];previewApply=apply;
    if(!f)throw Error('找不到檔案預覽；請重新開啟工作包。');
    previewSource={path:f.path,text:String(f.text??''),description:f.description||''};
    const source=previewSource,bytes=new TextEncoder().encode(source.text);
    const verify='wc -c -- '+shellQuote(source.path)+' && sha256sum -- '+shellQuote(source.path);
    const multiple=previewFiles.length>1,index=previewFiles.indexOf(f);
    const steps=multiple?'<button data-action="r119-file-prev">上一檔</button><button data-action="r119-file-next">下一檔</button>':'';
    const navigation=multiple?'<aside class="r119-preview-files"><input type="search" value="'+esc(filter)+'" id="r119-file-search" placeholder="搜尋檔名…" aria-label="搜尋預覽檔案">'+previewFiles.map((x,i)=>'<button data-action="r119-file-select" data-id="'+i+'" data-r119-file-name="'+esc(x.path.toLowerCase())+'" aria-current="'+(i===index)+'">'+esc(x.path)+'</button>').join('')+'<p id="r146-file-empty" hidden>沒有符合的檔名</p></aside>':'';
    h.openDialog(source.path,'<div class="'+(multiple?'r119-preview-layout':'')+'">'+navigation+'<section class="r119-preview-main"><p>'+esc(source.description)+'</p><div class="r85-file-metadata"><b>UTF-8 大小</b><code>'+bytes.length+' bytes</code><b>SHA-256</b><code id="r85-preview-sha">計算中…</code></div><div class="a-actions"><button class="a-primary" data-action="r85-file-copy">複製完整內容</button><button data-action="r119-file-download">下載此檔案</button>'+steps+'</div><p id="r85-preview-status" role="status">檔案本體保留原始換行；複製後會顯示檔名、大小與 SHA-256。</p><textarea class="r85-file-preview" id="r85-file-preview" readonly spellcheck="false" aria-label="'+esc(source.path)+' 檔案本體">'+esc(source.text)+'</textarea><details class="r119-help"><summary>Linux 接收後校驗</summary><button data-action="r85-file-verify-copy">複製 Linux 校驗指令</button><pre class="a-code">'+esc(verify)+'</pre><p>接收端的 wc -c 與 sha256sum 都相符才表示傳輸完整。</p></details></section></div>',apply?'套用設定':undefined,apply);
    const search=$('#r119-file-search');
    if(multiple&&search){
      search.oninput=()=>{
        const query=search.value.trim().toLowerCase();
        let prev=-1,next=-1,count=0;
        for(const b of $$('[data-r119-file-name]')){
          b.hidden=!b.dataset.r119FileName.includes(query);
          if(b.hidden)continue;
          count++;
          const i=Number(b.dataset.id);
          if(i<index)prev=i;
          if(i>index&&next<0)next=i;
        }
        for(const [direction,id] of [['prev',prev],['next',next]]){
          const step=$('[data-action="r119-file-'+direction+'"]');
          if(step){step.disabled=id<0;step.dataset.id=id;}
        }
        const empty=$('#r146-file-empty');
        if(empty)empty.hidden=count>0;
      };
      search.oninput();
      $('.r119-preview-files [aria-current="true"]')?.scrollIntoView({block:'nearest'});
    }
    previewHash=root.WIUTransfer.sha(bytes).catch(e=>'無法計算：'+e.message);
    const hash=await previewHash;
    if(previewSource===source){const el=$('#r85-preview-sha');if(el)el.textContent=hash;}
  }
  async function copyPreviewFile(){
    if(!previewSource)return;const file=previewSource,bytes=new TextEncoder().encode(file.text);
    const hash=previewHash,metadata=digest=>'檔案 '+file.path+' · '+bytes.length+' bytes · SHA-256 '+digest;
    try{
      if(!navigator.clipboard?.writeText)throw Error('目前瀏覽器無法使用寫入剪貼簿 API');
      await navigator.clipboard.writeText(file.text);
      let verified='瀏覽器已回報寫入成功；未讀回系統剪貼簿';
      try{if(navigator.clipboard.readText){const actual=await navigator.clipboard.readText();verified=actual===file.text?'已讀回剪貼簿並逐字比對相符':'剪貼簿讀回內容不同，請勿傳送';if(actual!==file.text)throw Error(verified);}}catch(e){if(/讀回內容不同/.test(e.message))throw e;verified+='（讀取權限未授權）';}
      const digest=await hash;if(previewSource===file)displayPreviewStatus('瀏覽器複製：成功。'+verified+'。'+metadata(digest)+'。傳輸至 Linux 仍待校驗。');
    }catch(e){const digest=await hash;if(previewSource!==file)return;displayPreviewStatus('瀏覽器複製：失敗（'+e.message+'）。'+metadata(digest)+'。已保留檔案本體供手動選取 Ctrl+C；不要將此操作視為傳送完成。',true);const el=$('#r85-file-preview');el?.focus();el?.select();}
  }
  async function copyPreviewVerify(){
    if(!previewSource)return;
    const verify='wc -c -- '+shellQuote(previewSource.path)+' && sha256sum -- '+shellQuote(previewSource.path);
    try{await navigator.clipboard.writeText(verify);displayPreviewStatus('Linux 校驗指令已複製；在 Linux 執行後，把輸出和檔案大小／SHA-256 逐項核對。');}
    catch(e){displayPreviewStatus('無法複製校驗指令：'+e.message,true);}
  }
  function applyPlan(title,plan,next='connections'){
    const before=JSON.stringify(get());
    const changes=plan.changes||[];
    h.openDialog(title,'<p>先核對變更，再一次套用；既有資料可用復原回到上一步。<\/p><div class="a-change-list">'+changes.map(x=>'<div>'+esc(typeof x==='string'?x:x.message||x.description||[x.module,x.port,x.name,x.before!=null?'：'+x.before:'',x.after!=null?' → '+x.after:''].filter(Boolean).join(' '))+'<\/div>').join('')+'<\/div>'+errors(plan.issues), '套用變更',()=>{
      if(before!==JSON.stringify(get()))throw Error('專案已變更，請重新預覽。');
      if((plan.issues||[]).some(i=>i.severity==='error'))throw Error('請先修正上方介面設定錯誤。');
      h.commit(()=>h.setProject(plan.project,next),'已套用，可按復原回到前一步。');h.dialog.close();
    });
  }
  function start(){return '<div class="ux-setup-heading"><h2>你想從哪裡開始？<\/h2><p class="a-lead">選擇你手上已有的資料，接著一步一步完成 Top。<\/p><\/div><div class="ux-start-options" role="group" aria-label="選擇設計起點"><button class="ux-start-option" data-action="import-rtl"><strong>我已有子模組 RTL <span aria-hidden="true">→<\/span><\/strong><span>匯入 .v／.sv，確認要放入的模組與份數。<\/span><small>由內往外組裝 · Bottom-up<\/small><\/button><button class="ux-start-option" data-action="flow-top-interface"><strong>我先定義 Top 介面 <span aria-hidden="true">→<\/span><\/strong><span>列出對外接腳，再加入暫代模組規劃接線。<\/span><small>由外往內規劃 · Top-down<\/small><\/button><\/div>';}
  function guide(){return document.getElementById('a-workflow-guide')?.innerHTML||'<p>接線在連線表；組態在 Defines；暫代輸出在 Empty／工具包。最後下載 ZIP，依 README 執行。<\/p>';}
  function banner(){const p=get();if(!['eight-lane-v1','eight-lane-v2'].includes(p.flow?.tutorial))return '';const steps=F.tutorialTasks(p),next=steps.find(x=>!x.done),done=steps.filter(x=>x.done).length;return '<section class="ux-advanced-guide" aria-label="8 通道練習的目前步驟"><p class="a-hint">8 通道練習 · '+done+' / '+steps.length+' 步已完成<\/p><h3>'+esc(next?.title||'範例接線已完成')+'<\/h3><p>'+esc(next?.why||'到Linux 工作包核對暫代 Top 輸出，然後下載完整檔案。')+'<\/p>'+(next?'<button class="a-primary" data-action="flow-tutorial-step" data-id="'+esc(next.id)+'">'+(next.id==='package'?'核對Linux 工作包':'核對並完成這一步 →')+'<\/button>':'<button class="a-primary" data-action="bundle-open">核對Linux 工作包<\/button>')+'<details class="a-reference-details"><summary>查看全部步驟與練習說明<\/summary><p>'+(p.flow.mode==='top-down'?'從 Top 介面開始':'從子模組 RTL 開始')+' · 每條通道把 req 經過兩個示範模組送到 ack；這是接線練習。<\/p><ol>'+steps.map(s=>'<li>'+esc((s.done?'已完成 · ':'')+s.title)+'<\/li>').join('')+'<\/ol><button data-action="flow-tutorial-stop">退出練習，返回我的專案<\/button><\/details><\/section>';}
  function example(){h.startPractice(root.WIUFocusGuide.createTemplate(),'graph');h.dialog.close();}
  function topInterface(){h.openDialog('先建立 Top 介面','<p>每行 <code>方向 名稱 範圍<\/code>，例如 <code>input req [63:0]<\/code>；也能貼上 module 的完整介面。只增加／核對宣告，既有接線保留。<\/p><label>Top 名稱<input id="f-top-name" value="'+esc(get().top)+'" spellcheck="false"><\/label><label>介面清單<textarea id="f-interface" spellcheck="false" placeholder="input clk_a&#10;input rst_n_a&#10;input req [63:0]&#10;output ack [63:0]"><\/textarea><\/label>','預覽介面',()=>{const p=A.clone(get());p.top=$('#f-top-name').value.trim();p.entryRoute='top-down';if(!C.validName(p.top))throw Error('Top 名稱不是有效識別字。');applyPlan('核對 Top 介面',F.addTopInterface(p,$('#f-interface').value),'ports');});}
  function moduleInterface(){h.openDialog('先定義子模組介面','<p>RTL 還沒完成也能先接線。這裡生成標記清楚的暫代 RTL，輸出不預設接零；介面骨架尚未實作功能。<\/p><div class="a-grid2"><label>Module 名稱<input id="f-module-name" placeholder="例如 cemac_core"><\/label><label>建立幾個方塊<input id="f-module-count" type="number" min="1" max="64" value="1"><\/label><\/div><label>介面清單<textarea id="f-module-ports" spellcheck="false" placeholder="input clk&#10;input req [7:0]&#10;output ack [7:0]"><\/textarea><\/label>','預覽暫代模組',()=>{const p=A.clone(get()),name=$('#f-module-name').value.trim(),n=Number($('#f-module-count').value);if(p.modules.some(m=>m.name===name))throw Error('同名 module 已存在。請用匯入 RTL 更新介面。');if(!Number.isInteger(n)||n<1||n>64)throw Error('方塊數量請填 1～64。');const result=F.makePlaceholder(name,$('#f-module-ports').value,{config:p.defineConfig});if(result.issues?.some(x=>x.severity==='error'))throw Error(result.issues.map(x=>x.message).join('\n'));p.modules.push(result.module);p.rtlSources.push({name:result.filename,text:result.source});for(let i=0;i<n;i++)p.instances.push({id:'f_'+name+'_'+i,name:name+'_inst'+(n===1?'':'_'+i),module:name,parameters:{}});applyPlan('核對暫代介面',{project:p,changes:[name+'：'+result.module.ports.length+' ports，建立 '+n+' instances。'],issues:result.issues},'modules');});}
  function auto(){
 const R=root.WIUConnectionReview,original=get(),signature=JSON.stringify(original),plan=R.suggestions(original);
 const byId=new Map(plan.options.map(o=>[o.id,o])),inputs=plan.rows.filter(r=>r.pin.direction!=='output'),outputs=plan.rows.filter(r=>r.pin.direction==='output');
 const unique=R.exactMatches(original,plan),exact=new Set(unique),sources=new Map(outputs.map(r=>[r.pin.instance+'::'+r.pin.port,r]));
 const choices=new Map(),paged=plan.rows.length>80,pageSize=36;
 let query='',mode='all',offset=0;
 const hint=o=>o.kind==='internal'?o.sourceLabel:(o.kind==='top'?'新增 ':'沿用 ')+'Top.'+o.net;
 function table(rows,output=false){
   if(!rows.length)return '';
   return '<div class="a-tablebox" style="margin-top:10px"><table class="a-table r149-review"><thead><tr><th style="width:39%">'+(output?'輸出接腳':'目的接腳')+'</th><th>'+(output?'對外提供給 Top':'選擇來源')+'</th></tr></thead><tbody>'+rows.map(r=>'<tr><td><b>'+esc(r.pin.instanceName+'.'+r.pin.port)+'</b><small>'+esc(r.pin.direction+' · '+(r.pin.width||'?')+' bit')+'</small></td><td>'+(r.candidates.length?exact.has(r)?'<label style="display:inline-flex;flex-direction:row;align-items:center;gap:6px;margin:0"><input type="checkbox" data-r166-exact="'+r.index+'" data-r126-choice="'+r.index+'" value="'+r.candidates[0].id+'" aria-label="採用 '+esc(hint(r.candidates[0]))+' 接到 '+esc(r.pin.instanceName+'.'+r.pin.port)+'"> '+esc(hint(r.candidates[0]))+'</label>':'<select data-r126-choice="'+r.index+'" aria-label="選擇 '+esc(r.pin.instanceName+'.'+r.pin.port)+' 的接線"><option value="">保持未設定'+(r.candidates.length>1?' ('+r.candidates.length+' 個候選)':'')+'</option>'+r.candidates.map(o=>'<option value="'+o.id+'">'+esc(hint(o))+(o.id===r.shared&&o.id!==r.separate?' (共用)':'')+'</option>').join('')+'</select><small data-r126-reason></small>':esc(r.reason||'沒有相容候選'))+'</td></tr>').join('')+'</tbody></table></div>';
 }
 const groups=plan.groups.length?'<div class="r149-note"><strong>Clock / Reset</strong>　同名、同寬仍可能跨域. 請核對時脈域、重設來源與極性, 再選共用或分開.</div>'+plan.groups.map((g,index)=>'<div class="r149-domain" data-r149-domain="'+index+'"><strong><code>'+esc(g.port)+'</code> · '+g.width+' bit'+(g.signed?' signed':'')+' × '+g.rows.length+'</strong><button type="button" data-r149-shared="'+esc(g.port)+'">共用 Top.'+esc(g.net)+(g.existing?' (沿用)':'')+'</button><button type="button" data-r149-separate="'+esc(g.port)+'">分開建立 '+g.rows.length+' 個</button><button type="button" data-r149-clear>清除此組</button></div>').join(''):'';
 const quick=unique.length?'<label style="display:inline-flex;flex-direction:row;align-items:center;gap:6px;margin:0" title="完全同名且唯一的內部輸出或既有 Top input。Clock、Reset 與新 Top 接腳須逐項確認。"><input type="checkbox" data-r149-matched> 全選唯一同名來源 ('+unique.length+')</label>':'<span class="r149-sub">沒有可整批採用的唯一同名來源。</span>';
 function choose(){
   h.openDialog('同名建議 · 核對來源與目的',plan.rows.length?
     '<div class="r149-head"><strong>全專案 · '+plan.rows.length+' 個未接腳</strong><span>保留既有接線, 預覽後才套用.</span></div>'+groups+
     '<div class="r149-row" style="margin-top:12px">'+quick+'<span class="r149-sub" role="status" id="r149-selected"></span></div>'+
     (paged?'<p class="r149-sub">上方批次按鈕對整個專案生效. 搜尋只篩選下方清單, 已選接腳會跨頁保留.</p><div class="r149-row r149-pager"><input id="r149-lookup" type="search" placeholder="搜尋方塊、接腳或候選來源" aria-label="搜尋同名建議"><select id="r149-show" aria-label="篩選同名建議"><option value="all">全部接腳</option><option value="input">只看輸入</option><option value="output">只看輸出</option><option value="picked">已選接腳</option><option value="multi">多個候選</option></select><span id="r149-page" role="status" class="r149-sub"></span><button type="button" id="r149-prev">上一頁</button><button type="button" id="r149-next">下一頁</button></div><div id="r149-roster"></div>':table(inputs)+(outputs.length?'<details><summary>對外輸出 · '+outputs.length+' 個 output</summary><p>內部來源會隨 input 接好, 只有對外提供訊號才需要選取.</p>'+table(outputs,true)+'</details>':'')):'<p>所有接腳都已設定.</p>',plan.rows.length?'預覽選取接線':'',()=>{
       if(JSON.stringify(get())!==signature)throw Error('專案已變更, 請重新檢查.');
       const ids=plan.rows.map(r=>choices.get(r.index)).filter(Boolean);
       if(!ids.length)throw Error('請選擇至少一個候選.');
       const result=R.apply(get(),ids),names=new Map(get().instances.map(i=>[i.id,i.name]));
       const top=result.nets.filter(n=>n.direction!=='wire');
       const preview='<div class="r149-head"><strong>'+result.changes.length+' 筆接線 · 新增 '+top.length+' 個 Top 接腳</strong><span>整批可一次復原</span></div>'+
         (plan.rows.some(r=>r.separate&&choices.get(r.index))?'<div class="r149-note">套用前請再次確認 Clock / Reset 的來源與時脈域.</div>':'')+
         '<div class="a-tablebox"><table class="a-table r149-review"><thead><tr><th>來源</th><th>目的</th><th>實際線名 / 宣告</th></tr></thead><tbody>'+result.options.map(o=>'<tr><td>'+esc(o.sourceLabel)+'</td><td>'+esc(o.direction==='output'?'Top.'+o.net:o.target.instanceName+'.'+o.target.port)+'</td><td><code>'+esc(o.net)+'</code><small>'+esc(o.kind==='top'?'新增 Top '+o.direction:o.kind==='internal'?'內部連線':'沿用宣告')+'</small></td></tr>').join('')+'</tbody></table></div>'+
         '<details><summary>新增宣告與完整接線</summary><pre>'+esc(result.nets.map(n=>n.direction+' '+(n.range||'')+' '+n.name).concat(result.changes.map(c=>names.get(c.instance)+'.'+c.port+' = '+c.expr)).join('\n'))+'</pre></details>';
       h.openDialog('確認接線與 Top 介面變更',preview,'確認套用',()=>{
         if(JSON.stringify(get())!==signature)throw Error('專案已變更, 請重新預覽.');
         h.commit(()=>h.setProject(result.project,root.document?.querySelector('.a-shell:not([hidden]) .r145-pair')?'pairGraph':'connections'),'已套用選取接線, 可一次復原.',{command:root.WIUCommands.connection,scope:'top'});h.dialog.close();
       });
       const back=document.createElement('button');back.type='button';back.textContent='← 返回調整';back.onclick=choose;$('.a-dialog-foot').prepend(back);
     });
   if(!plan.rows.length)return;
   const selectors=new Map(),count=$('#r149-selected');
   const all=$('[data-r149-matched]');
   function blocked(row){
     const src=row.candidates[0].source;
     return src&&choices.has(sources.get(src.instance+'::'+src.port)?.index);
   }
   function set(row,id){
     if(id)choices.set(row.index,id);else choices.delete(row.index);
     const el=selectors.get(row.index);if(!el)return;
     if(el.type==='checkbox'){el.checked=!!id;return;}
     el.value=id||'';
     const o=byId.get(el.value);
     el.parentElement.querySelector('[data-r126-reason]').textContent=o?o.reason:row.candidates.length===1?'候選　'+hint(row.candidates[0]):'請核對來源與用途.';
   }
   function refresh(){
     const hidden=paged?choices.size-[...selectors.keys()].filter(k=>choices.has(k)).length:0;
     count.textContent='已選 '+choices.size+' 個接腳'+(hidden?' · 本頁外 '+hidden+' 個':'');
     if(all){
       const picked=unique.filter(r=>choices.has(r.index)).length;
       const available=unique.filter(r=>!blocked(r)||choices.has(r.index)).length;
       all.checked=picked>0&&picked===available;all.indeterminate=picked>0&&picked<available;all.disabled=!available;
       for(const check of $$('[data-r166-exact]')){
         const row=plan.rows[Number(check.dataset.r166Exact)];
         check.checked=choices.has(row.index);check.disabled=!check.checked&&!!blocked(row);
         check.title=check.disabled?'來源已選擇提供給 Top，請先取消該輸出設定。':'';
       }
     }
     plan.groups.forEach((g,i)=>{
       const host=$('[data-r149-domain="'+i+'"]');
       for(const key of ['shared','separate'])host.querySelector('[data-r149-'+key+']').setAttribute('aria-pressed',String(g.rows.every(r=>choices.get(r.index)===r[key])));
     });
   }
   function renderRows(){
     if(paged){
       const term=query.toLowerCase().trim();
       const found=plan.rows.filter(r=>(mode==='all'||mode===r.pin.direction||mode==='picked'&&choices.has(r.index)||mode==='multi'&&r.candidates.length>1)&&(!term||(r.pin.instanceName+'.'+r.pin.port).toLowerCase().includes(term)||r.candidates.some(o=>o.sourceLabel.toLowerCase().includes(term))));
       offset=Math.max(0,Math.min(offset,(Math.ceil(found.length/pageSize)-1)*pageSize));
       const part=found.slice(offset,offset+pageSize);
       $('#r149-page').textContent=found.length?(offset+1)+'–'+(offset+part.length)+' / '+found.length:'0 項';
       $('#r149-prev').disabled=!offset;$('#r149-next').disabled=offset+pageSize>=found.length;
       $('#r149-roster').innerHTML=part.length?table(part.filter(r=>r.pin.direction!=='output'))+table(part.filter(r=>r.pin.direction==='output'),true):'<p>沒有符合的接腳.</p>';
     }
     selectors.clear();
     for(const el of $$('[data-r126-choice]')){
       const i=Number(el.dataset.r126Choice),row=plan.rows[i];selectors.set(i,el);set(row,choices.get(i));
       el.onchange=()=>{set(row,el.type==='checkbox'&&!el.checked?'':el.value);if(paged&&mode==='picked')renderRows();else refresh();};
     }
     refresh();
   }
   if(paged){
     const lookup=$('#r149-lookup'),show=$('#r149-show'),content=$('.a-dialog-content'),bar=$('.r149-pager');
     function update(){const delta=bar.getBoundingClientRect().top-content.getBoundingClientRect().top;renderRows();if(delta<4){content.scrollTop=0;content.scrollTop=bar.getBoundingClientRect().top-content.getBoundingClientRect().top;}}
     lookup.value=query;show.value=mode;
     lookup.oninput=()=>{query=lookup.value;offset=0;update();};
     show.onchange=()=>{mode=show.value;offset=0;update();};
     $('#r149-next').onclick=()=>{offset+=pageSize;update();};
     $('#r149-prev').onclick=()=>{offset-=pageSize;update();};
   }
   renderRows();
   plan.groups.forEach((g,i)=>{
     const host=$('[data-r149-domain="'+i+'"]');
     for(const key of ['shared','separate','clear'])host.querySelector('[data-r149-'+key+']').onclick=()=>{for(const r of g.rows)set(r,r[key]);if(paged&&mode==='picked')renderRows();else refresh();};
   });
   if(all)all.onchange=()=>{for(const r of unique)if(!all.checked||!blocked(r))set(r,all.checked?r.candidates[0].id:'');if(paged&&mode==='picked')renderRows();else refresh();};
   refresh();
 }
 choose();
}
  function quickInstance(moduleName){
    root.WIUBridge?.finish();
    const plan=F.planInstances(get(),moduleName,{count:1});
    if(plan.issues.length)throw Error(plan.issues.map(x=>x.message).join('；'));
    const inst=plan.added[0];
    h.commit(()=>h.setProject(plan.project,'graph'),'已放入 '+inst.name+'；Ctrl+Z 復原。',{scope:'top',label:'新增方塊 '+inst.name});
    h.dialog.close();h.locateInstance?.(inst.id);
  }
  function instances(moduleName){
    const p=get();if(!p.modules.length)throw Error('先匯入 RTL 或定義子模組介面。');
    const chosen=p.modules.find(m=>m.name===moduleName)||p.modules[0];
    h.openDialog('批次放入方塊','<p>只新增方塊，既有名稱、參數、接線與圖面位置不變。遇到已使用的名稱會跳過該編號。</p><label>Module<select id="f-repeat-module">'+p.modules.map(m=>'<option value="'+esc(m.name)+'" '+(m.name===chosen.name?'selected':'')+'>'+esc(m.name)+'</option>').join('')+'</select></label><div class="a-grid2"><label>新增幾顆<input id="f-repeat-count" type="number" min="1" max="64" value="1"></label><label>起始編號<input id="f-repeat-start" type="number" min="0" value="0"></label></div><label>名稱前綴<input id="f-repeat-base" value="'+esc(chosen.name+'_inst_')+'" spellcheck="false"></label><p class="a-hint">例如 lane 搭配編號會產生 lane0、lane1。統一既有 gen_top 名稱需另外執行「核對 gen_top 名稱」。</p>','預覽新增名稱',()=>{
      const before=JSON.stringify(get()),plan=F.planInstances(get(),$('#f-repeat-module').value,{count:Number($('#f-repeat-count').value),base:$('#f-repeat-base').value,start:Number($('#f-repeat-start').value),numbered:true});
      if(plan.issues.length)throw Error(plan.issues.map(x=>x.message).join('；'));
      const mod=plan.project.modules.find(m=>m.name===plan.added[0].module),params=(mod.parameters||[]).filter(p=>!p.local);
      h.openDialog('放入 '+plan.added.length+' 顆方塊','<p>保留 '+get().instances.length+' 顆既有方塊。以下可逐顆覆寫參數；空白沿用模組預設。</p><div class="a-tablebox"><table class="a-table"><thead><tr><th>新方塊</th>'+params.map(p=>'<th>'+esc(p.name)+'<small>預設 '+esc(p.value)+'</small></th>').join('')+'</tr></thead><tbody>'+plan.added.map(i=>'<tr><td><code>'+esc(i.name)+'</code></td>'+params.map(p=>'<td><input data-r119-inst="'+esc(i.id)+'" data-r119-param="'+esc(p.name)+'" aria-label="'+esc(i.name+'.'+p.name)+'" placeholder="模組預設"></td>').join('')+'</tr>').join('')+'</tbody></table></div><div id="r119-repeat-impact" role="status"></div>','放入 Top',()=>{
        if(JSON.stringify(get())!==before)throw Error('專案已變更，請重新預覽。');const next=root.WIUWorkflowR119.namedParameters(plan.project,plan.added,collect());
        h.commit(()=>h.setProject(next,'graph'),'已放入 '+plan.added.length+' 顆；可一次復原。',{scope:'top',label:'新增 '+plan.added.length+' 顆方塊'});
        h.dialog.close();h.locateInstance?.(plan.added[0].id);
      });
      function collect(){const values={};for(const el of $$('[data-r119-inst]')){values[el.dataset.r119Inst]||={};values[el.dataset.r119Inst][el.dataset.r119Param]=el.value;}return values;}
      function preview(){try{const next=root.WIUWorkflowR119.namedParameters(plan.project,plan.added,collect());const map=root.WIUImportReview.pinMap(next);$('#r119-repeat-impact').textContent=plan.added.map(i=>i.name+'：'+[...map.values()].filter(p=>p.instance===i.id).map(p=>p.port+' '+(p.error?'未解析':p.width+'b')).join(', ')).join('；');$('[data-dialog="apply"]').disabled=false;}catch(e){$('#r119-repeat-impact').textContent=e.message;$('[data-dialog="apply"]').disabled=true;}}
      $$('[data-r119-inst]').forEach(el=>el.addEventListener('input',preview));preview();

    });
    $('#f-repeat-module').addEventListener('change',e=>{$('#f-repeat-base').value=e.target.value+'_inst_';});
  }
  function parameters(){const p=get(),params=Array.isArray(p.parameters)?p.parameters:Object.entries(p.parameters||{}).map(([name,value])=>({name,value:String(value)}));h.openDialog('Top 參數','<p class="a-note a-warn">Top parameter 和 localparam 會寫入 org 的 module 內、生成區外。每個方塊的參數覆寫在方塊設定中調整。<\/p><p>每行 <code>名稱 = 值<\/code>，例如 <code>DATA_W = 64<\/code>。內部常數可寫 <code>localparam NAME = 值<\/code>。給單個方塊的覆寫值，請到「放入模組」展開「已放入 Top」，在對應方塊的「設定」填入。<\/p><textarea id="f-parameters" spellcheck="false">'+esc(params.map(x=>(x.local?'localparam ':'')+x.name+' = '+x.value).join('\n'))+'<\/textarea>','預覽參數',()=>{const rows=$('#f-parameters').value.split(/\n/).filter(x=>x.trim()).map(x=>{const m=/^\s*(?:(localparam|parameter)\s+)?([A-Za-z_][\w$]*)\s*=\s*(.+?)\s*$/.exec(x);if(!m)throw Error('每行需為 名稱 = 值。');const old=params.find(p=>p.name===m[2]);return {...(old||{}),name:m[2],value:m[3],local:m[1]==='localparam'};});if(new Set(rows.map(x=>x.name)).size!==rows.length)throw Error('參數名稱重複。');const p=A.clone(get());p.parameters=rows;const ctx=C.resolveParameters({parameters:C.projectView(p).parameters},{});if(ctx.errors.length)throw Error(ctx.errors.map(x=>x.message||x).join('\n'));applyPlan('核對 Top 參數',{project:p,changes:rows.map(x=>x.name+' = '+x.value),issues:[]},'ports');});}
  function standard(){const p=A.clone(get()),plan=C.standardNamesPlan(p);const changes=plan.changes||plan.mappings||[];for(const x of changes){const i=p.instances.find(i=>i.id===(x.id||x.instance));if(i){i.name=x.after||x.to||x.name;delete i.nameBinding;}}applyPlan('核對 gen_top 標準方塊名稱',{project:plan.project||p,changes:changes.map(x=>(x.before||x.from)+' → '+(x.after||x.to||x.name)),issues:(plan.conflicts||[]).map(x=>({...x,severity:'error'}))});}
  function deliveryOverview(p,cfg,outs){
    const values=outs.slice(0,3).map(o=>'<code>'+esc(o.port+' = '+o.expr)+'<\/code>（'+(o.defaulted?'預設':'自訂')+'）').join('、')+(outs.length>3?'，其餘 '+(outs.length-3)+' 個請看核對表':'');
    return '<section class="ux-file-purpose" aria-label="正常設計與可選 Empty 的差別"><h3>一般使用，從正常 Top 開始<\/h3><dl><div><dt>正常設計<\/dt><dd><code>'+esc(p.top)+'.v<\/code> ＋子模組，保留你設定的接線。使用 ASIC define；FPGA 模擬再加入 FPGA define。<\/dd><\/div><div><dt>可選 Empty<\/dt><dd><code>'+esc(p.top)+'.empty.v<\/code> 保留同名模組的介面，替換其內部實作；原本的子模組與接線不保留。<code>.output.cfg<\/code> 只設定這份暫代電路'+(values?'；目前為 '+values:'')+'。<\/dd><\/div><\/dl><p class="a-hint">若 '+esc(p.top)+' 被 chip_top 引用，它就是 chip_top 的子模組；Empty 可作為該子模組的暫代版本。正常與 Empty 擇一編譯。單一輸出留空 <code>.pin()<\/code> 是另一件事，仍保留正常模組功能。<\/p><button data-action="bundle-review">核對實際接線、留空與 Empty 值<\/button><\/section>';
  }
  function scriptPreview(p,apply){return showFiles(root.WIUWorkflowR119.executionFiles(p),0,apply);}
  function showFiles(list,index=0,apply=null){if(!list.length)throw Error('目前沒有可預覽檔案。');return showFilePreview(list[Math.max(0,Math.min(index,list.length-1))],list,apply);}
  function scriptSettings(draft){
    const before=JSON.stringify(get()),p=A.clone(draft||get()),c=K.scriptConfig(p),used=p.modules.filter(m=>p.instances.some(i=>i.module===m.name));
    const val=key=>esc(c[key]);
    const reviewField=(row,i)=>row?.renameReview?'<label><input type="checkbox" data-script-review="'+i+'"> 已確認外部 RTL 與改名後的專案一致。若要用工作包內的 RTL，請清空上方路徑。<\/label>':'';
    const argFields='<label>gen_top 參數（每行一個參數，不加 shell 引號）<textarea id="f-script-gen-args">'+esc(c.genTopArgs.join('\n'))+'<\/textarea><\/label><label>Python 參數（例如 -u，每行一個）<textarea id="f-script-python-args">'+esc(c.pythonArgs.join('\n'))+'<\/textarea><\/label><details><summary>Grid 與共用環境（選用）<\/summary><p>本機執行可留白。Grid 請填會等待工作完成的 launcher；只提交不代表成功。Bash 環境檔會在 worker 載入，產生、編譯與模擬共用此設定。<\/p><label>Launcher 執行檔及參數（每行一個）<textarea id="f-script-launcher">'+esc(c.launcher.join('\n'))+'<\/textarea><\/label><label>Bash 環境設定檔路徑<input id="f-script-env" value="'+esc(c.environmentScript)+'"><\/label><\/details>';
    h.openDialog('Linux 執行設定','<p>設定會隨專案保存，也會同步到下載的 .sh 與 README。相對路徑以解壓後、與 .sh 同層的資料夾為基準；直接填 Linux 實際路徑。<\/p><div class="ux-script-fields"><label>Top module 名稱<input id="f-script-top" value="'+esc(p.top)+'" spellcheck="false"><\/label><p class="a-hint">這是專案本身的 Top 名稱，會一起更新 RTL、org、cfg 與腳本檔名。<\/p><h3>1. Define 檔案<\/h3><p>留白使用網站下載的檔案；填入路徑則改用指定的 define。外部檔案需與網站 Defines 設定一致。<\/p><label>ASIC／共用 define 路徑<input id="f-script-asic" value="'+val('asicDefine')+'" placeholder="留白：./&lt;top&gt;_asic_define.v" spellcheck="false"><\/label><label>FPGA define 路徑<input id="f-script-fpga" value="'+val('fpgaDefine')+'" placeholder="留白：./&lt;top&gt;_fpga_define.v" spellcheck="false"><\/label><h3>2. 子模組 RTL 來源／link<\/h3><p>一種 module 設定一次，多個方塊共用。留白使用下載檔；填入完整檔案路徑，腳本會建立 <code>&lt;module&gt;.v<\/code> link。<\/p><div class="a-tablebox"><table class="a-table ux-script-sources"><thead><tr><th>Module／下載來源<\/th><th>外部 RTL 檔案路徑（可留白）<\/th><\/tr><\/thead><tbody>'+used.map((m,i)=>{const row=c.sources.find(r=>r.moduleId?r.moduleId===m.id:r.module===m.name);return '<tr><td><b>'+esc(m.name)+'<\/b><small>'+esc(m.sourceFilename||m.filename||m.name+'.v')+'<\/small><\/td><td><input data-script-source="'+i+'" value="'+esc(row?.path||'')+'" placeholder="例如 ../../blocks/'+esc(m.name)+'/src_rtl/'+esc(m.name)+'.v" spellcheck="false">'+reviewField(row,i)+'<\/td><\/tr>';}).join('')+'<\/tbody><\/table><\/div><h3>3. 外部工具位置<\/h3><label>gen_empty.py 路徑<input id="f-script-empty" value="'+val('genEmpty')+'" spellcheck="false"><\/label><p class="a-hint">預設 ./gen_empty.py 表示你會把自備的工具放在解壓後、與 .sh 同層的資料夾；ZIP 不附這支 Python。<\/p><div class="ux-script-tool-grid"><label>gen_top 執行檔名稱／路徑（不含參數）<input id="f-script-gen-top" value="'+val('genTop')+'" spellcheck="false"><\/label><label>Python 執行檔名稱／路徑（不含參數）<input id="f-script-python" value="'+val('python')+'" spellcheck="false"><\/label><\/div>'+argFields+'<p class="a-hint">例如 python -u：執行檔填 python，參數填 -u。合法路徑可含空白，不要加外層引號；不展開 shell 變數。<\/p><p class="a-hint">路徑會寫入工作包. 網站無法讀取或驗證這些路徑下的 RTL 或 define 檔案.請使用與此專案匯入來源相同的版本。<\/p><\/div>','預覽設定',()=>{
      p.top=$('#f-script-top').value.trim();
      const sources=c.sources.filter(r=>!used.some(m=>r.moduleId?m.id===r.moduleId:m.name===r.module));
      for(const [i,m] of used.entries()){
        const path=$('[data-script-source="'+i+'"]').value.trim(),review=$('[data-script-review="'+i+'"]');
        if(!path)continue;
        if(review&&!review.checked){review.focus();throw Error('請確認 '+m.name+' 的外部 RTL 已同步，或清空路徑使用工作包內的檔案。');}
        sources.push({moduleId:m.id||'',module:m.name,path});
      }
      p.companyConfig={...c,genTopArgs:$('#f-script-gen-args').value.split('\n').filter(x=>x!==''),pythonArgs:$('#f-script-python-args').value.split('\n').filter(x=>x!==''),launcher:$('#f-script-launcher').value.split('\n').filter(x=>x!==''),environmentScript:$('#f-script-env').value.trim(),genTop:$('#f-script-gen-top').value.trim(),genEmpty:$('#f-script-empty').value.trim(),python:$('#f-script-python').value.trim(),asicDefine:$('#f-script-asic').value.trim(),fpgaDefine:$('#f-script-fpga').value.trim(),sources};
      if(p.modules.some(m=>m.name===p.top))throw Error('Top 名稱不能與子模組名稱相同。');
      K.scriptPlan(p);
      scriptPreview(p,()=>{if(before!==JSON.stringify(get()))throw Error('專案已變更，請重新設定。');h.commit(()=>h.setProject(p,'bundle'),'Linux 執行設定已保存。');h.dialog.close();});
    });
  }

  // Copy state, terminal receipt, generation and verification are distinct.
  let transfer=null,transferIndex=0,transferPhase=-1,transferSignature='',transferBatchSize=5,transferStatus='',transferLastStart=0,transferCopied=false,transferBusy=false;
  let transferEvidence=null,transferReceiptText='';
  function transferMatches(entries){
    return !!(transfer&&entries.length&&transferSignature===JSON.stringify(entries));
  }
  function transferProgress(){
    if(!transfer)return '尚未傳送';
    const received=transferEvidence?.received?'收件回報符合':'收件待確認';
    const verified=transferEvidence?.verified?'SHA-256 回報符合':'SHA-256 待確認';
    return '工作包 '+transfer.id.slice(0,12)+' · '+received+' · '+verified;
  }
  function syncTransferProgress(){
    const progress=root.document?.getElementById('wiu-transfer-overview');
    if(progress&&transferMatches(packageReview().entries))progress.textContent=transferProgress();
  }
  function resetReceipt(){
    transferEvidence=null;transferReceiptText='';transferCopied=false;transferStatus='';
  }
  function restartReception(){
    if(!transfer)return;
    resetReceipt();
    transferPhase=0;transferLastStart=0;transferIndex=0;transferView();syncTransferProgress();
  }
  function transferStart(fresh=false){
    const snapshot=files();
    if(!fresh&&transferMatches(snapshot)){transferView();return;}
    h.openDialog('傳送工作包到 Linux','<p>準備 '+snapshot.length+' 份檔案。接下來依序切換 bash、啟動接收、貼上資料及核對 SHA-256。</p><label>Linux 已存在的接收資料夾<input id="f-linux-target" value="'+esc(transfer?.target||'/tmp')+'" spellcheck="false"></label>','開始傳送',async()=>{
      const target=$('#f-linux-target'),input=files();
      if(input!==snapshot)throw Error('專案已變更，請重新開啟傳送。');
      const prepared=await root.WIUTransfer.prepare(input,target.value.trim());
      if(!target.isConnected||!h.dialog.open)return;
      if(files()!==input)throw Error('專案已變更，請重新建立工作包。');
      transfer=prepared;transferSignature=JSON.stringify(input);
      transferIndex=0;transferLastStart=0;transferPhase=-1;resetReceipt();syncTransferProgress();transferView();
    });
  }
  function transferView(){
    if(!transfer)return;if(!transferMatches(files()))throw Error('工作包內容已變更，請重新傳送。');let body='',kind='',content='';
    const last=Math.min(transfer.chunks.length,transferIndex+transferBatchSize);
    if(transferPhase===-1){kind='shell';content='bash';body='<h3>1. 先切換 bash</h3><p>csh 不支援下一步的多行命令。複製 <code>bash</code> 到 Linux，<b>按 Enter</b>，看到新提示字元後繼續。完成後可用 exit 返回原 shell。</p>';}
    else if(transferPhase===0){kind='command';content=transfer.command;body='<h3>2. 啟動 Linux 接收器</h3><p>確認目前在 bash。貼上命令後<b>按 Enter</b>；等 Linux 顯示 <code>Linux receiver ready</code> 再繼續。</p><small>'+esc(transfer.target)+' · '+transfer.files.length+' 個檔案 · '+transfer.chunks.length+' 段</small>';}
    else if(transferPhase===1){kind='segment';content=transfer.chunks.slice(transferIndex,last).join('\n');body='<h3>3. 貼上第 '+(Math.floor(transferIndex/transferBatchSize)+1)+' 批，共 '+Math.ceil(transfer.chunks.length/transferBatchSize)+' 批</h3><p>複製這批資料，貼到正在執行的接收器，<b>按 Enter</b>。Linux 應顯示 RECEIVED '+last+'/'+transfer.chunks.length+'；未收到時先重貼這一批。</p><progress max="'+transfer.chunks.length+'" value="'+transferIndex+'"></progress>';}
    else {kind='check';content='CHECK';body='<h3>4. 校驗完整檔案</h3><p>貼上 CHECK 後<b>按 Enter</b>。請核對 Linux 的檔案數、SHA-256 與 COMPLETE 回報。</p>';}
    body+='<textarea id="r126-transfer-content" readonly rows="'+(kind==='shell'||kind==='check'?1:5)+'" aria-label="目前要貼到 Linux 的內容">'+esc(content)+'</textarea><button class="a-primary" data-action="linux-transfer-copy" data-kind="'+kind+'">'+(transferCopied?'再次複製':'複製這一步')+'</button><p id="r126-copy-status" role="status">'+esc(transferStatus||'尚未複製；網站無法直接讀取 Linux 狀態。')+'</p>';
    if(transferPhase<2)body+='<button data-action="r126-transfer-continue">'+(transferPhase===-1?'已在 Linux 執行 bash → 下一步':transferPhase===0?'已看到 receiver ready → 貼資料':'已貼上、按 Enter 並核對 RECEIVED → '+(last===transfer.chunks.length?'校驗檔案':'下一批'))+'</button>';
    else body+='<label>貼回本次終端回報<textarea id="r94-linux-receipt" rows="4" placeholder="RECEIVED …\nVerified '+transfer.files.length+' files and all SHA-256 hashes.\nCOMPLETE: '+esc(transfer.directory)+'">'+esc(transferReceiptText)+'</textarea></label><button data-action="linux-transfer-verify">核對接收與校驗回報</button><p id="r94-linux-receipt-state" role="status">'+esc(transferProgress())+' · 產生、編譯與模擬尚未驗證</p><button data-action="linux-transfer-guide" '+(transferEvidence?.verified?'':'disabled')+'>接著在 Linux 產生 RTL</button>';
    body+='<details><summary>重傳與接收資訊</summary><p>'+esc(transfer.directory)+'</p><button data-action="linux-transfer-retry" '+(!transferIndex?'disabled':'')+'>重貼上一批</button><button data-action="linux-transfer-new">更換接收位置</button><button data-action="linux-transfer-command">重新啟動接收器</button><p>重貼相同段落可恢復，不會覆寫不同的檔案。</p></details>';
    h.openDialog('傳送到 Linux',body);
    const receipt=$('#r94-linux-receipt');
    if(receipt)receipt.oninput=()=>{
      transferReceiptText=receipt.value;transferEvidence=null;
      $('#r94-linux-receipt-state').textContent=transferProgress();
      $('[data-action="linux-transfer-guide"]').disabled=true;
      syncTransferProgress();
    };
  }
  async function transferCopy(kind){
    if(!transfer||transferBusy)return;
    const field=$('#r126-transfer-content'),status=$('#r126-copy-status'),button=$('[data-action="linux-transfer-copy"]');
    if(!field||!status)return;
    transferBusy=true;if(button)button.disabled=true;status.textContent='正在複製…';
    try{await navigator.clipboard.writeText(field.value);if(!status.isConnected)return;transferCopied=true;transferStatus='已複製到本機；請貼到 Linux 並按 Enter。尚未核實 Linux 接收。';status.textContent=transferStatus;}
    catch(e){if(!status.isConnected)return;transferStatus='複製失敗：'+e.message+'。可手動選取文字複製。';status.textContent=transferStatus;field.select();}
    finally{transferBusy=false;if(button?.isConnected)button.disabled=false;}
  }
  function transferContinue(){
    // This is an explicit user acknowledgement, not remote telemetry.
    if(transferPhase===-1)transferPhase=0;else if(transferPhase===0)transferPhase=1;else if(transferPhase===1){transferLastStart=transferIndex;transferIndex=Math.min(transfer.chunks.length,transferIndex+transferBatchSize);if(transferIndex===transfer.chunks.length)transferPhase=2;}
    transferCopied=false;transferStatus='';transferView();
  }
  function transferVerify(){
    if(!transferMatches(files()))throw Error('工作包已變更，請重新開始。');
    transferReceiptText=$('#r94-linux-receipt')?.value||'';
    transferEvidence=root.WIUTransfer.receipt(transfer,transferReceiptText);
    const receipt=transferEvidence;
    $('[data-action="linux-transfer-guide"]').disabled=!receipt.verified;
    syncTransferProgress();
    $('#r94-linux-receipt-state').textContent='貼回回報核對：Linux 已接收 '+(receipt.received?'符合':'待確認')+' · '+(receipt.verified?'檔案 SHA-256 校驗符合':'檔案 SHA-256 校驗待確認')+' · 產生、編譯／模擬仍未確認。網站沒有直接連接 Linux。';
  }

  // Shared gen_empty parser limitations reported in company workflow tests.
  // Advisory only: the website must never silently modify .org or shared tools.
  function compatibilityNotices(p){
    const rows=[];
    const clockAssigns=(p.assigns||[]).filter(a=>/clk|clock|rst|reset/i.test(a.target||'')||/clk|clock/i.test(a.expr||''));
    for(const a of clockAssigns)rows.push({kind:'shared-tool',ref:'assign '+(a.target||'<未命名>'),message:'共享 gen_empty 對一般 clock assign 的解析可能失敗。可在專案 .org 使用經實測確認的等價寫法；不改共享 gen_empty，不修改已生成 RTL。'});
    for(const n of (p.nets||[]).filter(x=>x.direction==='input'&&/[()]/.test(x.range||'')))rows.push({kind:'shared-tool',ref:'input '+n.name+' '+n.range,message:'共享 gen_empty 的輸入位寬解析可能不接受括號算式。先核對有效位寬，再使用已驗證的等價 .org 表達式；不代表解析器已修正。'});
    if(!rows.length)rows.push({kind:'unknown',ref:'外部解析器',message:'本設計沒有命中已知的兩種語法特徵，但網站無法證明外部 gen_empty 能解析全部 .org；仍須在 Linux 實際生成及驗證。'});
    return rows;
  }
  // Each deliverable has its own eligibility. The four views below read the
  // same results, without making an Empty or tool setting block standalone RTL.
  const purposes={rtl:'Top RTL',org:'gen_top · org',empty:'Empty 輸出',linux:'Linux 工作包'};
  function selectPurpose(id){deliveryPurpose=Object.hasOwn(purposes,id)?id:'rtl';}
  function openPurpose(id){
    selectPurpose(id);
    h.show('bundle');
    const choice=root.document?.querySelector('.wiu-delivery [aria-pressed="true"]');
    choice?.closest('.a-panel')?.scrollTo?.(0,0);
    choice?.focus({preventScroll:true});
  }
  const issueKey=i=>JSON.stringify([i.code,i.ref,i.port,i.modes,i.message||i.reason||String(i)]);
  const uniqueIssues=list=>Array.from(new Map(list.map(i=>[issueKey(i),i])).values());
  function status(id,issues=[],extra={}){
    return {id,label:purposes[id],errors:uniqueIssues(issues.filter(i=>i.severity!=='warning')),
      warnings:uniqueIssues(issues.filter(i=>i.severity==='warning')),...extra};
  }
  function normalTopFile(){
    const p=get();return {path:(root.WIUArchitectureActions?.filename?.(p)||p.top)+'.v',text:C.exportVerilog(p),description:'目前組態的 Top 接線。編譯時請一併提供子模組 RTL 與相同的 Defines。'};
  }
  function orgFile(){
    const p=get();return {path:p.top+'.v.org',text:K.org(p),description:'目前組態的 gen_top 輸入。請在 Linux 使用相符的子模組來源與 Defines。'};
  }
  function designStatus(id,p){
    const org=id==='org';
    try{
      const snapshot=org?K.companyCompatibility(B.orgSnapshot(p)).project:p;
      const result=status(id,C.validate(snapshot,{target:org?'org':'verilog'}));
      // Exercise the actual writer too. For example, org may reject a layout
      // that the current Top can express without the company parser.
      if(!result.errors.length)(org?orgFile:normalTopFile)();
      return result;
    }catch(e){return status(id,e.issues?.length?e.issues:[{message:e.message}]);}
  }
  let reviewedDelivery;
  // On large projects, opening RTL should not build both Linux modes or inspect Empty.
  // Unvisited targets do not advertise readiness. Every actual writer still validates.
  function deliverySummary(purpose='all'){
    const p=get(),key=JSON.stringify(p);
    if(reviewedDelivery?.key!==key)reviewedDelivery={key,byPurpose:new Map()};
    const lazy=p.connections.length>250||p.instances.length>20||p.nets.length>160;
    return Object.keys(purposes).map(id=>{
      const cache=reviewedDelivery.byPurpose;
      if(cache.has(id))return cache.get(id);
      if(lazy&&purpose!=='all'&&purpose!==id)return status(id,[],{deferred:true});
      let row;
      if(id==='linux'){
        const {validation,entries}=packageReview();
        row=status(id,[...validation.errors,...(validation.warnings||[])],{entries,validation});
      }else if(id==='empty'){
        const empty=K.emptyValidation(p);
        row=status(id,[...empty.currentErrors,...empty.warnings],{validation:empty});
      }else row=designStatus(id,p);
      cache.set(id,row);return row;
    });
  }
  function button(action,label,{primary=false,disabled=false,attrs=''}={}){
    return '<button type="button" data-action="'+action+'" '+(primary?'class="a-primary" ':'')+(disabled?'disabled ':'')+attrs+'>'+esc(label)+'</button>';
  }
  function details(summary,body,attrs=''){
    return '<details class="wiu-delivery-more" '+attrs+'><summary>'+esc(summary)+'</summary>'+body+'</details>';
  }
  function repair(issue){
    const code=issue.code||'',ref=issue.ref;
    if(code==='MULTIPLE_DRIVERS'&&ref?.drivers?.length)return root.WIUCheckDisplay.driverButtons(issue,esc);
    if(code==='COMPANY_NO_INSTANCES')return get().modules.length?button('flow-instances','加入方塊'):button('wb-add','新增子模組');
    if(code==='COMPANY_PROFILES'||/^PROFILE_/.test(code))return button('bundle-profile-options','管理組態');
    if(/^COMPANY_SCRIPT_/.test(code))return button('bundle-script-settings','修改工具路徑');
    if(['COMPANY_MODE_CFG','STUB_OUTPUT','STUB_DUPLICATE','STUB_EXPRESSION','STUB_CYCLE'].includes(code)){
      return button('delivery-fix-empty',code==='STUB_OUTPUT'?'移除或重新指定':'編輯 Empty 輸出',{attrs:'data-id="'+esc(issue.port||'')+'"'});
    }
    if(code==='STUB_TOP')return button('project-name','修改 Top 名稱');
    if(['STUB_RANGE','STUB_DIRECTION','STUB_PORT','STUB_DUPLICATE_PORT'].includes(code))return button('wb-open','編輯 Top 介面',{attrs:'data-id="top"'});
    if(['BUNDLE_TOP_PARAMETER','ORG_TOP_PARAMETERS','STUB_PARAMETER'].includes(code))return button('flow-parameters','編輯 Top 參數');
    if(code==='BUNDLE_INSTANCE_NAME')return button('flow-standard-names','核對方塊名稱');
    if(['COMPANY_MODE_DEFINES','COMPANY_MODE_ORG','STUB_CONFIG','BUNDLE_MACRO_STATE','BUNDLE_MODE_SELECTOR'].includes(code)||ref?.type==='defines')return button('defines-open','編輯 Defines');
    if(['COMPANY_MULTI_MODULE','COMPANY_MODE_SOURCES'].includes(code)||/(?:缺少.+RTL\s*原始碼|Missing.+RTL)/i.test(issue.message||''))return button('import-rtl','匯入來源');
    if(ref?.type&&['net','module','assign','instance','connection','advanced','prelude','top'].includes(ref.type))
      return button('issue-locate','定位問題',{attrs:'data-ref="'+esc(JSON.stringify(ref))+'"'});
    if(/^COMPANY_/.test(code))return button('readme','相容性說明');
    return '<button data-tab="check">檢查設計</button>';
  }
  function blockers(issues){
    if(!issues.length)return '';
    return '<section class="wiu-delivery-blocked" aria-label="匯出前待修正">'+
      issues.map(i=>'<div><span>'+esc(root.WIUCheckDisplay.message(i))+'</span>'+repair(i)+'</div>').join('')+'</section>';
  }
  function notices(list){
    return list.length?details('另有 '+list.length+' 項提醒，可繼續匯出',list.map(i=>'<p>'+esc(root.WIUCheckDisplay.message(i))+'</p>').join('')):'';
  }

  function childSource(p,id){
    const m=p.modules.find(m=>m.id===id);
    if(!m)throw Error('找不到所選的模組, 請重新選擇.');
    const f=B.moduleFile(p,m);
    if(!f)throw Error('沒有完整來源檔, 請先匯入子模組 RTL.');
    return {path:f.name.split('/').pop(),text:f.text,description:'專案保存的完整來源檔, 包含同檔定義.'};
  }
  function deliveryChild(files,m,primary){
    const path=m.sourceFilename||m.filename||m.name+'.v',f=files.get(path)?.trim(),attrs='data-id="'+esc(m.id)+'"',name=path.split('/').pop();
    const type=m.interfaceOnly||m.placeholder?'介面骨架, 未實作功能':'完整來源檔, 含同檔其他定義';
    return '<div class="wiu-child-file"><span><code>'+esc(m.name)+'</code> · '+(f?type:'尚未匯入來源')+'</span>'+
      (f?button('delivery-child-download','下載 '+name,{primary,attrs})+button('delivery-child-preview','預覽',{attrs}):button('import-rtl','匯入來源'))+
      button('quick-instance','把 '+m.name+' 加入 Top',{attrs:'data-id="'+esc(m.name)+'"'})+'</div>';
  }
  function childArea(p) {
    if(!p.modules.length)return '';
    const m=p.modules.find(m=>m.id===h.getActiveChild())||(!p.instances.length?p.modules[0]:null);
    const files=B.sourceMap(p),other=p.modules.filter(x=>x!==m),list=other.map(x=>deliveryChild(files,x,false)).join('');
    const body=m?deliveryChild(files,m,!p.instances.length)+(other.length?details('選擇其他子模組 ('+other.length+')',list):''):list;
    return p.instances.length?details('下載子模組來源 · '+p.modules.length+' 個定義',body):body;
  }
  function normalDelivery(row){
    const p=get(),disabled=!!row.errors.length;
    const noChild=!p.instances.length,hasLogic=p.nets.length||p.assigns?.length||p.advanced||p.prelude;
    const child=noChild?'<h3>Top 尚未放入方塊</h3><p>'+esc(p.top)+'.v 不含任何子模組. '+(p.modules.length?'可先下載子模組, 或加入 Top 再接線.':'請先建立或匯入子模組.')+'</p>'+(p.modules.length?childArea(p):button('wb-add','新增子模組',{primary:true})+button('import-rtl','匯入 RTL')):'';
    return child+'<h3>'+esc(p.top)+'.v</h3><p>'+(noChild?(hasLogic?'保留 Top 現有宣告與邏輯, 不含子模組方塊.':'只有 Top 外殼, 不含子模組與接線.'):'保留完整 Top 接線. 編譯時需另備子模組 RTL 和相同的 Defines.')+'</p>'+
      blockers(row.errors)+'<div class="a-actions">'+
      button('delivery-normal-download',noChild?(hasLogic?'仍下載 0 方塊 Top':'仍下載空 Top'):'下載 Top RTL',{primary:!noChild,disabled})+
      button('delivery-normal-preview','預覽與複製',{disabled})+'</div>'+notices(row.warnings)+(noChild?'':childArea(p))+
      details('其他格式與專案備份','<p>一般下載保留產生器註解。需要精簡檔案時，可另外下載不含產生器與線路註解的版本。</p><div class="a-actions">'+
        button('download-output','下載精簡 .v',{disabled,attrs:'data-kind="verilog"'})+button('save','儲存可續編專案 .wiu.json')+'</div>');
  }
  function orgDelivery(row){
    const p=get(),disabled=!!row.errors.length;
    const raw=!!(p.advanced||p.prelude||p.importUnresolved?.length);
    const rawReady=raw&&row.errors.every(i=>['RAW_ACK_REQUIRED','IMPORT_ACK_REQUIRED'].includes(i.code));
    return '<h3>'+esc(p.top)+'.v.org</h3><p>供 gen_top 讀取的目前組態。需要 ASIC／FPGA 兩種組態、所有來源和腳本時，請選 Linux 工作包。</p>'+
      blockers(row.errors)+'<div class="a-actions">'+
      button('download-output','下載 .v.org',{primary:true,disabled,attrs:'data-kind="org"'})+
      button('delivery-org-preview','預覽與複製',{disabled})+
      button('download-output','下載 Define 檔',{disabled:D.validate(p.defineConfig).some(i=>i.severity==='error'),attrs:'data-kind="defines"'})+'</div>'+
      (raw?'<p>進階原文需要另外核對，候選檔須交由外部工具驗證。</p>'+button('download-raw','確認並下載含原文的候選檔…',{disabled:!rawReady}):'')+
      notices(row.warnings)+details('格式、原始指令與相容性','<div class="a-actions"><button data-tab="advanced">編輯 org 格式與原文</button>'+
      (p.originalOrg?button('original-org','下載匯入時的原始 org'):'')+button('flow-standard-names','核對方塊名稱')+'</div>'+
      compatibilityNotices(p).map(i=>'<p><code>'+esc(i.ref)+'</code>　'+esc(i.message)+'</p>').join(''));
  }
  function emptyFiles(){
    const p=get(),result=K.stub(p);return [
      {path:p.top+'.empty.v',text:result.verilog,description:'網站生成的目前組態 Empty RTL；與正常 Top 同名，編譯時擇一。'},
      {path:p.top+'.output.cfg',text:result.configText,description:'供外部 gen_empty 使用的輸出覆寫；未列出的輸出預設接 0。'},
      {path:'README.md',text:'# '+p.top+' Empty\n\n此包由 WrapItfUp 網站生成，尚未執行外部 gen_empty、編譯或模擬。\n\n- '+p.top+'.empty.v：目前單一組態的暫代 Top，保留對外介面，內部不包含原始方塊與接線。\n- '+p.top+'.output.cfg：外部 gen_empty 輸出覆寫；沒有列出的 output 預設接 0。\n- 正常 Top 與 Empty 為同名模組，請擇一編譯。\n- 需要 ASIC／FPGA 分支與外部工具鏈執行腳本，請下載 Linux 工作包。\n',description:'Empty 使用方式'}
    ];
  }
  function emptyDelivery(row){
    const p=get(),v=row.validation,custom=v.outputs.filter(x=>!x.defaulted).length,disabled=!!row.errors.length;
    const ports=C.projectView(p).nets.filter(n=>n.direction==='output');
    return '<h3>'+esc(p.top)+'.empty.v　+　'+esc(p.top)+'.output.cfg</h3>'+
      '<p>保留 Top 對外介面，替代內部實作。正常版與 Empty 同名，編譯時擇一。</p>'+
      '<div class="a-actions">'+button('bundle-stub-edit','設定 Empty 輸出',{disabled:!ports.length&&!v.config.outputTies.length})+
        button('bundle-cfg-import','貼上 output.cfg',{disabled:!ports.length})+
        '<span>'+ports.length+' 個輸出 · '+custom+' 個自訂 · '+(v.outputs.length-custom)+' 個預設全 0</span></div>'+
      blockers(row.errors)+(!disabled&&v.errors.length?details('目前組態可下載，其他組態有待修正項目',blockers(v.errors)):'')+
      '<div class="a-actions">'+button('delivery-empty-download','下載 Empty 與 cfg',{primary:true,disabled})+
      button('delivery-empty-preview','預覽 Empty RTL',{disabled})+button('delivery-empty-cfg-preview','預覽 cfg',{disabled})+'</div>'+
      notices(row.warnings)+'<p class="wiu-delivery-hint">下載內容由網站產生。Linux 工作包會一併帶入 cfg，供 gen_empty 使用。</p>';
  }
  function linuxBundle(row){
    const p=get(),cfg=B.normalize(p.bundleConfig),c=K.scriptConfig(p);
    const disabled=!!row.errors.length,entries=row.entries,outputCount=(p.nets||[]).filter(n=>n.direction==='output').length;
    const current=transferMatches(entries);
    return '<h3>'+esc(p.top)+'-design.zip</h3><p>ASIC／FPGA · 正常與 Empty。包括來源、org、cfg、Defines 及執行腳本。</p>'+
      blockers(row.errors)+'<div class="a-actions">'+
        button('bundle-download','下載 Linux 工作包',{primary:true,disabled})+
        button('linux-transfer',current?'繼續文字傳送':'分段文字傳送',{disabled})+
        root.WIUExperience.commandButton('bundle-show-files',{disabled,label:entries.length?'查看 '+entries.length+' 份檔案':'工作檔案'})+'</div>'+
      (!disabled?'<div class="wiu-delivery-terminal"><span id="wiu-transfer-overview">'+esc(current?transferProgress():'Linux 收件與 SHA-256 尚未確認')+'</span>'+
        button('linux-guide','Linux 執行指令')+'</div>':'')+notices(row.warnings)+
      details('Linux 工具與來源','<p>gen_top　<code>'+esc(c.genTop)+'</code>　Python　<code>'+esc(c.python)+'</code>　外部來源 '+c.sources.filter(x=>x.path).length+' 個</p><div class="a-actions">'+
        button('bundle-script-settings','修改工具路徑')+button('bundle-script-preview','檢視執行腳本',{disabled})+button('bundle-readme','工作包說明',{disabled})+'</div>')+
      details('Empty 設定與接線核對','<div class="a-actions">'+button('bundle-stub-edit','設定 Empty 輸出',{disabled:!outputCount&&!cfg.outputTies.length})+
        button('bundle-cfg-import','貼上 output.cfg',{disabled:!outputCount})+'</div>'+
        (!disabled?deliveryOverview(p,cfg,row.validation.outputs||[]):'<p>修正上述項目後即可核對完整接線。</p>')+
        '<p>未列的輸出預設為 0。即使所有輸出都接 0，仍需保留空 cfg。</p>')+
      details('組態、Defines 與方塊名稱','<div class="a-actions">'+button('defines-open','編輯 Defines')+
        button('bundle-profile-save','保存組態快照')+button('flow-standard-names','核對方塊名稱')+'</div>'+
        profilesHtml(cfg),'id="ux-bundle-profile-options"');
  }
  function bundle(){
    const p=get(),rows=deliverySummary(deliveryPurpose),selected=rows.find(r=>r.id===deliveryPurpose);
    const show={rtl:normalDelivery,org:orgDelivery,empty:emptyDelivery,linux:linuxBundle};
    const all=h.getSiteIssues(),counts=root.WIUCheckDisplay.counts(all);
    const warnings=all.filter(i=>i.severity==='warning');
    const siteWarnings=warnings.length?details('查看 '+warnings.length+' 項提醒',warnings.map(i=>'<p>'+esc(root.WIUCheckDisplay.message(i))+'</p>').join('')):'';
    const siteKeys=new Set(warnings.map(issueKey));
    const specific={...selected,warnings:selected.warnings.filter(i=>!siteKeys.has(issueKey(i)))};
    return '<div class="wiu-delivery"><div class="wiu-delivery-title"><h2>匯出</h2><span><code>'+esc(p.top)+'</code> · '+p.instances.length+' 個方塊 · '+p.modules.length+' 個模組定義</span>'+button(h.isPractice()?'wb-practice-save':'save','儲存可續編專案 .wiu.json')+'</div>'+
      '<section class="wiu-site-check"><div><b>網站接線檢查</b><button type="button" data-action="review-queue">'+counts.text+'</button><span>外部編譯 / 模擬未執行</span></div>'+siteWarnings+'</section>'+
      '<div class="wiu-delivery-content"><nav aria-label="選擇匯出內容">'+rows.map(r=>{
        const count=r.errors.length;
        const stat=root.WIUCheckDisplay.counts(r.errors);
        const state=r.deferred?'點選檢查':count?[stat.errors?stat.errors+' 項阻擋':'',stat.pending?stat.pending+' 待接':''].filter(Boolean).join(' · '):(!p.instances.length&&r.id==='rtl'?'0 方塊 · 先選擇內容':'可下載');
        return '<button type="button" data-action="delivery-purpose" data-id="'+r.id+'" aria-pressed="'+(selected===r)+'"><strong>'+r.label+'</strong><small class="'+(r.deferred?'deferred':count?'blocked':'ready')+'">'+state+'</small></button>';
      }).join('')+'</nav><section aria-label="'+selected.label+'">'+show[deliveryPurpose](specific)+'</section></div>'+
      '<p class="wiu-delivery-hint">各檔案分別檢查下載條件. 外部 gen_top / gen_empty 尚未執行. 需保留接線與圖面供下次編輯時, 請另存 .wiu.json.</p></div>';
  }
  function verificationSetup(){
    const existing=get().quickVerification||{};
    const options=(all,current)=>all.map(([id,label])=>'<option value="'+id+'" '+(current===id?'selected':'')+'>'+label+'<\/option>').join('');
    h.openDialog('編譯／模擬設定','<p>使用外部工具產生 RTL 後，填入 Testbench 並取得 Linux 命令。<\/p><div class="a-grid2"><label>版本<select id="r95-kind">'+options([['normal','正常'],['empty','Empty']],existing.kind||'normal')+'<\/select><\/label><label>模式<select id="r95-mode">'+options([['asic','ASIC'],['fpga','FPGA']],existing.mode||'asic')+'<\/select><\/label><\/div><label>Testbench 路徑<input id="r95-tb" value="'+esc(existing.tb||'')+'" placeholder="tb/example_tb.sv"><\/label><label>Testbench module（不確定可留白）<input id="r95-top" value="'+esc(existing.top||'')+'"><\/label><details><summary>進階設定<\/summary><label>模擬器<select id="r95-simulator">'+options([['vcs','VCS'],['iverilog','Icarus']],existing.simulator||'vcs')+'<\/select><\/label><label>PASS 標記<input id="r95-marker" value="'+esc(existing.marker||'TB_RESULT PASS')+'"><\/label><\/details>','產生指令',()=>{
      const c={kind:$('#r95-kind').value,mode:$('#r95-mode').value,tb:$('#r95-tb').value.trim(),top:$('#r95-top').value.trim(),simulator:$('#r95-simulator').value,marker:$('#r95-marker').value.trim()};
      if(!c.tb||!c.marker||/[\r\n]/.test(c.tb+c.top+c.marker))throw Error('請填有效的 Testbench 路徑與 PASS 標記。');
      const p=A.clone(get());p.quickVerification=c;h.commit(()=>h.setProject(p,'bundle'));
      const cmd='python3 run_wiu.py verify --run latest --implementation '+c.kind+' --device '+c.mode+' --testbench '+shellQuote(c.tb)+(c.top?' --tb-top '+shellQuote(c.top):'')+' --simulator '+c.simulator+' --pass-marker '+shellQuote(c.marker);
      h.openDialog('Linux 驗證命令','<p>請在工作包資料夾貼上命令，按 Enter。<\/p><pre class="a-code" id="r95-verify-command">'+esc(cmd)+'<\/pre><p>未執行：只有新編譯產物、無錯誤 log、testbench PASS 同時成立才算通過。<\/p>','複製命令',async()=>{try{await navigator.clipboard.writeText(cmd);h.toast('已複製。請貼到 Linux，按 Enter，再核對結果。');}catch(e){h.toast('無法複製：'+e.message);}});
    });
  }
  function linuxSteps(fromTransfer=false){
    const {validation,entries}=packageReview();
    if(validation.errors.length||!entries.length){openPurpose('linux');return;}
    if(fromTransfer&&(!transferMatches(entries)||!transferEvidence?.verified))throw Error('請先核對本包的 Linux 收件與 SHA-256 回報。');
    const p=get(),plan=K.scriptPlan(p);
    const directory=fromTransfer&&transfer?transfer.directory:null,quote=s=>"'"+s.replaceAll("'","'\"'\"'")+"'";
    const cmd=(directory?'cd '+quote(directory)+' && ':'')+'python3 run_wiu.py diagnose && python3 run_wiu.py generate';
    h.openDialog('在 Linux 產生 RTL','<p>'+(directory?'接收資料已校驗時，貼上以下命令會進入本次接收資料夾。':'先在 Linux 輸入 bash 並按 Enter，再進入解壓後的工作包資料夾。')+'複製以下命令，貼上後按 Enter。<\/p><pre class="a-code" id="r94-linux-command">'+esc(cmd)+'<\/pre><button class="a-primary" data-action="linux-guide-copy">複製執行指令<\/button><p class="r94-status">'+esc(directory?transferProgress():'ZIP 收件及檔案校驗請在 Linux 確認')+' · 產生、編譯與模擬尚未驗證<\/p><p>成功後按下方按鈕取得編譯／模擬指令；請使用當次 runs/&lt;run&gt;/output 內的 filelist。正常與 Empty 請分別使用 <code>normal-asic.f / normal-fpga.f<\/code>、<code>empty-asic.f / empty-fpga.f<\/code>，兩者不可一起編譯。<\/p><button data-action="linux-verify-setup">編譯／模擬命令<\/button><details><summary>進階設定與驗證<\/summary><p>gen_top：<code>'+esc(plan.config.genTop)+'<\/code> · gen_empty：<code>'+esc(plan.config.genEmpty)+'<\/code> · Python：<code>'+esc(plan.config.python)+'<\/code><\/p><button data-action="bundle-script-settings">修改工具路徑<\/button><p>請另行準備外部工具。VCS 編譯要同時檢查 log 與新產物，模擬要有測試 PASS。詳細記錄保存於工作包產生的 runs 目錄。<\/p><\/details>');
  }
  function profilesHtml(config){return (config.profiles||[]).map((x,i)=>'<div class="a-card"><b>'+esc(x.name)+'<\/b> · '+x.defineConfig.rows.filter(r=>r.enabled).length+' 個啟用 define <button data-action="bundle-profile-load" data-id="'+i+'">預覽並切換<\/button><button data-action="bundle-profile-remove" data-id="'+i+'">移除快照…<\/button><\/div>').join('');}
  function saveProfile(){h.openDialog('保存目前 Define 組態','<p>保存目前所有 Defines 和 include 引用檔。連線由同一專案重新檢查，不會保存另一份不同步的接線。使用 <code>asic<\/code>、<code>fpga<\/code> 名稱下載時會產生合併的 ASIC／FPGA 分支；合併前會驗證 FPGA 旗標。<\/p><label>組態名稱<input id="f-profile-name" value="asic" spellcheck="false"><\/label>','保存快照',()=>{const p=A.clone(get()),c=B.normalize(p.bundleConfig),name=$('#f-profile-name').value.trim();if(!/^[A-Za-z][A-Za-z0-9_-]*$/.test(name)||name==='current')throw Error('請使用英文字母開頭的名稱；current 保留給目前組態。');const profile={name,defineConfig:D.normalize(p.defineConfig)},i=c.profiles.findIndex(x=>x.name===name);if(i>=0)throw Error('此快照名稱已存在。請先移除舊快照，或使用不同名稱。');c.profiles.push(profile);p.bundleConfig=c;h.commit(()=>h.setProject(p,'bundle'));h.dialog.close();});}
  // r85 Empty editor: the whole 56-output matrix remains in one dialog.
  let stubEditing=null,stubFilter='all';
  function stubModel(){
    const ui=stubEditing;if(!ui)return null;
    const ties=$$('[data-stub-port]').filter(x=>x.value.trim()).map(x=>({port:x.dataset.stubPort,expr:x.value.trim()}));
    const config={...ui.config,outputTies:ties.concat(ui.retained.filter(x=>!x.removed).map(x=>({port:x.port,expr:x.expr})))},validation=K.emptyValidation(ui.project,config),issues=[...validation.errors];
    return {config,validation,issues};
  }
  function stubWidth(name,result){
    const row=stubEditing?.ports.find(n=>n.name===name);if(!row)return null;
    try{return C.parseRange(row.range,result?.context||{}).width;}catch{return null;}
  }
  function stubLiteral(width,kind){
    if(!Number.isInteger(width)||width<1)throw Error('無法解析本輸出位寬；請先核對 Top parameter 和範圍。');
    if(kind==='zero')return width+"'d0";
    if(kind==='one')return width+"'h"+'f'.repeat(Math.ceil(width/4));
    return '';
  }
  function stubActual(expr,width){
    if(!expr)return '0（預設，整個 output）';
    const m=/^(\d+)'([bdho])([0-9a-fA-F_]+)$/i.exec(expr);
    if(!m)return '運算式（需模擬決定）';
    try{const radix={b:2,o:8,d:10,h:16}[m[2].toLowerCase()],digits=m[3].replaceAll('_',''),number=radix===16?'0x'+digits:radix===8?'0o'+digits:radix===2?'0b'+digits:digits;
      const val=BigInt(number)&((1n<<BigInt(width))-1n),hex=val.toString(16).toUpperCase();return '0x'+hex+(width<=16?' · '+val.toString(2).padStart(width,'0'):'');
    }catch{return '運算式（需模擬決定）';}
  }
  function stubRefresh(focusFirst=false){
    if(!stubEditing||!$('#r85-stub-search'))return [];
    const model=stubModel(),issues=model.issues,filterQuery=$('#r85-stub-search').value.trim().toLowerCase(),selected=$$('[data-stub-select]').filter(x=>x.checked);
    const errorsBy=new Map();for(const issue of issues){if(!issue.port)continue;if(!errorsBy.has(issue.port))errorsBy.set(issue.port,[]);errorsBy.get(issue.port).push(issue.message);}
    let visible=0;
    for(const row of $$('[data-stub-row]')){
      const name=row.dataset.stubRow,input=row.querySelector('[data-stub-port]'),value=input.value.trim(),warn=errorsBy.get(name)||[];
      const matches=!filterQuery||name.toLowerCase().includes(filterQuery)||value.toLowerCase().includes(filterQuery),show=matches&&(stubFilter==='all'||(stubFilter==='custom'&&!!value)||(stubFilter==='errors'&&!!warn.length));
      row.hidden=!show;if(show)visible++;
      const warning=row.querySelector('[data-stub-error]'),width=stubWidth(name,model.validation),hint=row.querySelector('[data-stub-example]');
      input.setAttribute('aria-invalid',warn.length?'true':'false');if(!warn.length)input.classList.remove('r85-stub-focus');
      warning.textContent=warn.join(' / ');warning.hidden=!warn.length;
      if(hint)hint.textContent=width?('範例：'+stubLiteral(width,'zero')+'／'+stubLiteral(width,'one')+'；'+width+"'d1 只讓最低位為 1"):'範圍尚無法求值，請核對參數';
      const actual=row.querySelector('[data-stub-actual]');if(actual)actual.textContent=width?stubActual(value,width):'位寬待確認';
    }
    for(const el of $$('[data-stub-filter]'))el.setAttribute('aria-pressed',el.dataset.stubFilter===stubFilter?'true':'false');
    const errSummary=$('#r85-stub-errors'),errorPorts=[...new Set(issues.filter(i=>i.port).map(i=>i.port))];
    const extras=$('#r126-retained-ties');
    if(extras){
      const rows=stubEditing.retained.filter(x=>!x.removed);
      extras.hidden=!rows.length;
      extras.innerHTML=rows.length?'<h3>需核對的既有設定</h3><p>這些設定失去對應 output 或重複。請移除，或重新指定；確認套用前不會改動專案。</p>'+rows.map(r=>'<div class="a-note" data-retained-row="'+r.index+'"><b>'+esc(r.originalPort)+'</b><code> = '+esc(r.expr)+'</code><label>重新指定 output<select data-stub-remap="'+r.index+'" aria-label="重新指定 '+esc(r.originalPort)+'"><option value="'+esc(r.port)+'">'+esc(r.port)+(stubEditing.ports.some(n=>n.name===r.port)?'':'（已不存在／不是有效 output）')+'</option>'+stubEditing.ports.filter(n=>n.name!==r.port).map(n=>'<option value="'+esc(n.name)+'">'+esc(n.name)+'</option>').join('')+'</select></label><span role="status">'+esc((errorsBy.get(r.port)||[]).join('；')||'重新指定已通過 Empty 檢查，待套用')+'</span><button aria-label="移除 '+esc(r.originalPort)+' 設定" data-action="r126-tie-remove" data-id="'+r.index+'">移除此設定</button></div>').join(''):'';
    }
    const unidentified=issues.filter(i=>!i.port);
    errSummary.innerHTML=issues.length?'<strong>'+issues.length+' 個檢查錯誤（'+errorPorts.length+' 個欄位）<\/strong><p>點選問題名稱可跳到該輸入框，不會把錯誤藏到表格底部。<\/p>'+errorPorts.map(name=>'<button class="r85-stub-error-link" data-action="r85-stub-locate" data-id="'+esc(name)+'">'+esc(name)+'：'+esc((errorsBy.get(name)||[])[0])+'<\/button>').join('')+unidentified.map(i=>'<p>'+esc(i.message)+'<\/p>').join(''):'<span>✓ ASIC／FPGA Empty 表達式檢查通過；但尚未在 Linux 生成或模擬。<\/span>';
    errSummary.classList.toggle('r85-invalid-status',!!issues.length);
    const count=$('#r85-stub-count');if(count)count.textContent='顯示 '+visible+' / '+stubEditing.ports.length+' 個有效 output · '+stubEditing.retained.filter(x=>!x.removed).length+' 筆需核對設定 · '+model.config.outputTies.length+' 個明確覆寫 · '+(stubEditing.ports.length-new Set(model.config.outputTies.filter(t=>stubEditing.ports.some(p=>p.name===t.port)).map(t=>t.port)).size)+' 個預設 · '+selected.length+' 個勾選';
    if(focusFirst&&issues.length){
      const item=issues.find(i=>i.port),input=item&&$$('[data-stub-port]').find(x=>x.dataset.stubPort===item.port);
      if(input){stubFilter='all';$('#r85-stub-search').value='';for(const row of $$('[data-stub-row]'))row.hidden=false;const row=input.closest('[data-stub-row]'),table=$('.r85-stub-table');if(table&&row){table.scrollTop+=row.getBoundingClientRect().top-table.getBoundingClientRect().top-Math.floor(table.clientHeight/3);table.scrollLeft=0;}input.focus({preventScroll:true});input.classList.add('r85-stub-focus');}
      else errSummary.scrollIntoView({block:'center'});
    }
    return issues;
  }
  function stubSet(port,kind,validation=null){
    const width=stubWidth(port,validation||stubModel().validation),el=$$('[data-stub-port]').find(x=>x.dataset.stubPort===port);
    if(!el)return;
    el.value=kind==='default'?'':stubLiteral(width,kind);if(!validation)stubRefresh();
  }
  function stubEdit(resume=false){
    const saved=resume?stubEditing:null;
    if(resume&&saved?.snapshot!==JSON.stringify(get()))throw Error('原專案已變更，請重新編輯 Empty 輸出。');
    const p=A.clone(get()),config=B.normalize(p.bundleConfig),ports=C.projectView(p).nets.filter(x=>x.direction==='output');
    const seen=new Set(),retained=[];
    config.outputTies.forEach((tie,index)=>{if(!ports.some(n=>n.name===tie.port)||seen.has(tie.port))retained.push({...tie,index,originalPort:tie.port});seen.add(tie.port);});
    stubEditing=saved||{project:p,config,ports,retained,snapshot:JSON.stringify(get())};stubFilter=saved?.draft?.filter||'all';
    const result=B.validate(p,config),width=n=>stubWidth(n.name,result);
    h.openDialog('Empty 輸出設定 · '+ports.length+' outputs','<p>留白＝預設全 0；需要全 1 請按「全位元 1」。只會將明確設定的輸出寫到 cfg。<\/p><div class="r85-stub-toolbar"><input id="r85-stub-search" placeholder="搜尋 output 名稱／設定式" aria-label="搜尋 Empty 輸出"><div class="r85-stub-filters" role="group" aria-label="Empty 篩選"><button data-action="r85-stub-filter" data-stub-filter="all" aria-pressed="true">全部<\/button><button data-action="r85-stub-filter" data-stub-filter="custom">只看自訂<\/button><button data-action="r85-stub-filter" data-stub-filter="errors">只看錯誤<\/button><\/div><\/div><div class="r85-stub-batch"><button data-action="r85-stub-select-visible">勾選目前顯示<\/button><button data-action="r85-stub-batch" data-id="zero">選取的全位元 0<\/button><button data-action="r85-stub-batch" data-id="one">選取的全位元 1<\/button><button data-action="r85-stub-batch" data-id="default">選取的恢復預設<\/button><button data-action="r85-stub-unselect">取消勾選<\/button><\/div><p id="r85-stub-count" role="status"><\/p><div id="r85-stub-errors" role="alert" class="r85-stub-errors"><\/div><div id="r126-retained-ties"></div><div class="r85-stub-table"><table class="a-table"><thead><tr><th>選取<\/th><th>Output／位寬<\/th><th>設定式與錯誤位置<\/th><th>快捷操作<\/th><th>預估結果<\/th><\/tr><\/thead><tbody>'+ports.map(n=>'<tr data-stub-row="'+esc(n.name)+'"><td><input type="checkbox" data-stub-select="'+esc(n.name)+'" aria-label="勾選 '+esc(n.name)+'"><\/td><td><b>'+esc(n.name)+'<\/b><small>'+esc(n.range||'1 bit')+' · '+esc(width(n)||'?')+' bit<\/small><\/td><td><input data-stub-port="'+esc(n.name)+'" value="'+esc(config.outputTies.find(x=>x.port===n.name)?.expr||'')+'" aria-label="'+esc(n.name)+' Empty 運算式" placeholder="留白＝預設全 0" spellcheck="false"><small data-stub-example><\/small><small class="r85-field-error" data-stub-error hidden><\/small><\/td><td><div class="r85-stub-quick"><button data-action="r85-stub-quick" data-id="'+esc(n.name)+'" data-kind="zero">全位元 0<\/button><button data-action="r85-stub-quick" data-id="'+esc(n.name)+'" data-kind="one">全位元 1<\/button><button data-action="r85-stub-quick" data-id="'+esc(n.name)+'" data-kind="default">預設<\/button><\/div><\/td><td><small data-stub-actual><\/small><\/td><\/tr>').join('')+'<\/tbody><\/table><\/div>','預覽 Empty／差異',()=>{
      if(stubRefresh(true).length)return;
      const model=stubModel(),config=model.config,result=K.stub(p,config),original=new Map(stubEditing.config.outputTies.map(x=>[x.port,x.expr])),next=new Map(config.outputTies.map(x=>[x.port,x.expr]));
      const changes=[...new Set([...ports.map(p=>p.name),...original.keys(),...next.keys()])].map(name=>{const w=stubWidth(name,model.validation)||1,before=original.get(name)||'',after=next.get(name)||'';return {name,exists:ports.some(p=>p.name===name),width:w,before,after,actual:ports.some(p=>p.name===name)?stubActual(after,w):'已移除失去對應的設定',changed:before!==after};});
      stubEditing.draft={
        query:$('#r85-stub-search').value,filter:stubFilter,
        values:$$('[data-stub-port]').map(x=>x.value),checks:$$('[data-stub-select]').map(x=>x.checked),
        scroll:$('.r85-stub-table').scrollTop,panel:$('.a-dialog-content').scrollTop
      };
      h.openDialog('Empty 差異核對 · '+config.outputTies.length+' 個覆寫','<button data-action="delivery-stub-back">← 返回編輯</button><p>套用前核對 '+changes.length+' 個 output：'+changes.filter(x=>x.changed).length+' 個和目前儲存值不同；'+config.outputTies.length+' 個在 cfg 明確覆寫；其餘仍保持預設全 0。<\/p><div class="r85-stub-table"><table class="a-table"><thead><tr><th>Output<\/th><th>位寬<\/th><th>儲存值<\/th><th>將套用的設定式<\/th><th>實際值／靜態判讀<\/th><\/tr><\/thead><tbody>'+changes.map(x=>'<tr class="'+(x.changed?'r85-diff-changed':'')+'"><td><b>'+esc(x.name)+'<\/b><\/td><td>'+x.width+' bit<\/td><td><code>'+esc(x.before||'預設接 0')+'<\/code><\/td><td><code>'+esc(x.exists?(x.after||'預設接 0'):'移除此設定')+'<\/code><\/td><td>'+esc(x.actual)+'<\/td><\/tr>').join('')+'<\/tbody><\/table><\/div><h3>下載時的 '+esc(p.top)+'.output.cfg（只含明確覆寫）<\/h3><pre class="a-code">'+esc(result.configText||'（空白：全部預設接零）')+'<\/pre><details><summary>查看網站生成的完整 Empty RTL（需另行驗證）<\/summary><pre class="a-code">'+esc(result.verilog)+'<\/pre><\/details><p class="a-hint">尚未執行外部 gen_empty、VCS 或自訂值模擬；請在目標環境另外驗收目前設計。<\/p>','確認並套用 Empty',()=>{
        if(JSON.stringify(get())!==stubEditing.snapshot)throw Error('專案已在另一個畫面變更；請重新編輯。');
        h.commit(()=>{const next=A.clone(get());next.bundleConfig=config;h.setProject(next,'bundle');});stubEditing=null;h.dialog.close();
      });
    });
    const draft=saved?.draft;
    if(draft){
      $('#r85-stub-search').value=draft.query;
      $$('[data-stub-port]').forEach((el,i)=>el.value=draft.values[i]);
      $$('[data-stub-select]').forEach((el,i)=>el.checked=draft.checks[i]);
    }
    stubRefresh();
    if(draft){$('.r85-stub-table').scrollTop=draft.scroll;$('.a-dialog-content').scrollTop=draft.panel;}
  }
  h.dialog.addEventListener('change',e=>{if(e.target.dataset.stubRemap!=null){const tie=stubEditing?.retained.find(r=>r.index===Number(e.target.dataset.stubRemap));if(tie){tie.port=e.target.value;stubRefresh();}}});
  h.dialog.addEventListener('input',e=>{if(e.target.id==='r85-stub-search'||e.target.dataset.stubPort)stubRefresh();});
  function cfgImport(){
    const p=A.clone(get()),snapshot=JSON.stringify(get());
    h.openDialog('貼上 Empty output.cfg','<p>每行一個完整 <code>assign output = expression;<\/code>。這份 cfg 將取代目前的 Empty 覆寫；未列出的輸出恢復預設 0，正常接線不變。<\/p><label>cfg 內容<textarea id="f-cfg-text" rows="8" spellcheck="false" placeholder="assign ack = 1\'b1;"><\/textarea><\/label><p class="a-hint">支援空白與 // 註解。保留原式，不自動改成其他常數或切片；位寬不同會提示核對補位／截斷。<\/p>','解析並預覽',()=>{
      const text=$('#f-cfg-text').value,config=B.normalize(p.bundleConfig),seen=new Set(),changes=[];
      config.outputTies=[];
      const nets=C.projectView(p).nets;
      const width=n=>{try{return C.parseRange(n.range,{}).width;}catch(_){return null;}};
      text.split(/\r?\n/).forEach((line,i)=>{
        const code=line.replace(/\/\/.*$/,'').trim();if(!code)return;
        const m=/^assign\s+([A-Za-z_][\w$]*)\s*=\s*(.+);\s*$/.exec(code);
        if(!m)throw Error('第 '+(i+1)+' 行需為完整的整個 output assign；不支援條件指令或部分 bit 覆寫。');
        const port=m[1],old=m[2].trim(),net=nets.find(n=>n.name===port&&n.direction==='output');
        if(!net)throw Error('第 '+(i+1)+' 行的 '+port+' 不是 Top output。');
        if(seen.has(port))throw Error(port+' 重複設定；請只保留你要使用的一行。');seen.add(port);
        const expr=old,reason='保留原始 Verilog 指派；不同位寬依指派規則補位或截斷。';
        config.outputTies.push({port,expr});changes.push({port,old,expr,reason});
      });
      const result=K.stub(p,config);
      h.openDialog('核對 cfg 與位寬','<p>將套用 '+changes.length+' 個覆寫。未列出的 output 由 gen_empty 預設接 0。<\/p>'+(changes.length?'<div class="a-tablebox"><table class="a-table"><thead><tr><th>Output<\/th><th>原設定<\/th><th>將使用<\/th><th>說明<\/th><\/tr><\/thead><tbody>'+changes.map(x=>'<tr><td>'+esc(x.port)+'<\/td><td><code>'+esc(x.old)+'<\/code><\/td><td><code>'+esc(x.expr)+'<\/code><\/td><td>'+esc(x.reason||'保留原設定')+'<\/td><\/tr>').join('')+'<\/tbody><\/table><\/div>':'<p>這會清除現有覆寫，恢復所有 output 預設為 0。<\/p>')+'<details><summary>查看將下載的 cfg<\/summary><pre class="a-code">'+esc(result.configText)+'<\/pre><\/details>','確認並套用 cfg',()=>{
        if(JSON.stringify(get())!==snapshot)throw Error('專案已變更，請重新貼上 cfg 並核對。');
        h.commit(()=>{const next=A.clone(get());next.bundleConfig=config;next.originalOutputCfg=text;h.setProject(next,'bundle');});h.dialog.close();
      });
    });
  }
  let reviewedPackage;
  function packageReview(){
    const p=get(),signature=JSON.stringify(p);
    if(reviewedPackage?.signature!==signature){
      reviewedPackage={signature,result:K.inspectPackage(p,p.bundleConfig)};
    }
    return reviewedPackage.result;
  }
  function files(){
    const {entries,validation}=packageReview();
    if(validation.errors.length)throw Error(validation.errors.map(x=>x.message).join('\n'));
    return entries;
  }
  const actions={
    'flow-open':()=>h.show('start'),'flow-example-bottom':()=>example('bottom-up'),'flow-example-top':()=>example('top-down'),
    'quick-instance':b=>quickInstance(b?.dataset.id),'flow-instances':b=>instances(b?.dataset.id),'flow-top-interface':topInterface,'flow-module-interface':moduleInterface,'flow-auto':auto,'flow-parameters':parameters,'flow-standard-names':standard,
    'flow-tutorial-stop':()=>h.commit(()=>{const p=A.clone(get());delete p.flow;h.setProject(p,'connections');}),
    'flow-tutorial-step':b=>{if(b.dataset.id==='package'||b.dataset.id==='export'){h.show('bundle');return;}applyPlan('核對範例：'+(F.tutorialTasks(get()).find(x=>x.id===b.dataset.id)?.title||b.dataset.id),F.previewTutorialStep(get(),b.dataset.id));},
    'r126-transfer-continue':transferContinue,'linux-transfer':()=>transferStart(),'linux-transfer-command':restartReception,'linux-transfer-restart':()=>{if(transfer){transferIndex=0;transferLastStart=0;transferPhase=-1;resetReceipt();transferView();syncTransferProgress();}}, 'linux-transfer-verify':transferVerify, 'linux-transfer-retry':()=>{if(transfer){transferIndex=transferLastStart;transferPhase=1;resetReceipt();transferView();syncTransferProgress();}}, 'linux-guide-copy':async()=>{try{await navigator.clipboard.writeText($('#r94-linux-command').textContent);h.toast('已複製指令。請貼到 Linux，按 Enter，再核對執行結果。');}catch(e){h.toast('複製失敗：'+e.message);}},'linux-transfer-new':()=>transferStart(true),'linux-transfer-phase':b=>{transferPhase=Number(b.dataset.id);transferView();},'linux-transfer-jump':()=>{const n=Number($('#r69-segment-number').value);if(!Number.isInteger(n)||n<1||n>transfer.chunks.length)throw Error('請輸入 1～'+transfer.chunks.length+' 的段號。');transferIndex=n-1;transferView();},'linux-transfer-guide':()=>linuxSteps(true),'linux-guide':()=>linuxSteps(false),'linux-verify-setup':verificationSetup,'linux-guide-step':()=>linuxSteps(false),'linux-transfer-copy':b=>transferCopy(b.dataset.kind),'linux-transfer-next':()=>{transferIndex=Math.min(transfer.chunks.length-1,transferIndex+transferBatchSize);transferView();},'linux-transfer-prev':()=>{transferIndex=Math.max(0,transferIndex-transferBatchSize);transferView();},'linux-transfer-batch-size':b=>{transferBatchSize=Number(b.dataset.id);transferView();},
    'r119-file-select':b=>showFiles(previewFiles,Number(b.dataset.id),previewApply),
    'r119-file-prev':b=>actions['r119-file-select'](b),'r119-file-next':b=>actions['r119-file-select'](b),
    'r119-file-download':()=>{h.download(previewSource.path.split('/').pop(),previewSource.text);displayPreviewStatus('已送出下載：'+previewSource.path+'；請在瀏覽器下載列表確認。');},
    'r85-file-copy':copyPreviewFile,'r85-file-verify-copy':copyPreviewVerify,
    'r126-tie-remove':b=>{const tie=stubEditing.retained.find(r=>r.index===Number(b.dataset.id));if(tie)tie.removed=true;stubRefresh();},
    'r85-stub-filter':b=>{stubFilter=b.dataset.stubFilter;stubRefresh();},
    'r85-stub-locate':b=>{stubFilter='all';$('#r85-stub-search').value='';stubRefresh();const retained=stubEditing?.retained.find(x=>!x.removed&&x.port===b.dataset.id),input=$$('[data-stub-remap]').find(x=>Number(x.dataset.stubRemap)===retained?.index)||$$('[data-stub-port]').find(x=>x.dataset.stubPort===b.dataset.id);input?.scrollIntoView({block:'center'});input?.focus({preventScroll:true});},
    'r85-stub-quick':b=>stubSet(b.dataset.id,b.dataset.kind),
    'r85-stub-batch':b=>{const chosen=$$('[data-stub-select]').filter(x=>x.checked);if(!chosen.length)throw Error('先勾選要批次設定的 output。');const validation=stubModel().validation;for(const x of chosen)stubSet(x.dataset.stubSelect,b.dataset.id,validation);stubRefresh();},
    'r85-stub-select-visible':()=>{$$('[data-stub-row]').filter(x=>!x.hidden).forEach(x=>x.querySelector('[data-stub-select]').checked=true);stubRefresh();},
    'r85-stub-unselect':()=>{$$('[data-stub-select]').forEach(x=>x.checked=false);stubRefresh();},
    'delivery-purpose':b=>openPurpose(b.dataset.id),
    'delivery-child-preview':b=>showFilePreview(childSource(get(),b.dataset.id)),
    'delivery-child-download':b=>{const f=childSource(get(),b.dataset.id);h.download(f.path,f.text);h.toast('已送出 '+f.path+' 下載.');},
    'delivery-rtl':()=>openPurpose('rtl'),'delivery-org':()=>openPurpose('org'),'delivery-empty':()=>openPurpose('empty'),
    'delivery-org-preview':()=>showFilePreview(orgFile()),
    'delivery-fix-empty':b=>{stubEdit();if(b.dataset.id)actions['r85-stub-locate'](b);},
    'delivery-stub-back':()=>stubEdit(true),
    'delivery-normal-download':()=>{const f=normalTopFile();h.download(f.path,f.text);h.toast('已送出 '+f.path+' 下載；請確認瀏覽器已保存。');},
    'delivery-normal-preview':()=>showFilePreview(normalTopFile()),
    'delivery-empty-download':()=>{const list=emptyFiles();h.download(get().top+'-empty.zip',B.zip(list),'application/zip');h.toast('已送出 Empty RTL＋cfg 下載；尚未編譯／模擬。');},
    'delivery-empty-preview':()=>showFiles(emptyFiles()),
    'delivery-empty-cfg-preview':()=>showFiles(emptyFiles(),1),
    'bundle-open':()=>openPurpose('linux'),'bundle-script-settings':()=>scriptSettings(),'bundle-script-preview':()=>scriptPreview(get()),'bundle-stub-edit':()=>stubEdit(),'bundle-cfg-import':cfgImport,
    'bundle-review':()=>{const file={text:K.review(get())};h.openDialog('核對這次下載的接線與 Empty 值','<p>以下直接核對目前專案；工作包不另加報告。每種模式分開列出正常接線、刻意留空、輸入常數與 Empty 預設／自訂值；不代表已執行模擬。<\/p><pre class="a-code">'+esc(file.text)+'<\/pre>');},
    'bundle-show-files':()=>{if(packageReview().validation.errors.length){openPurpose('linux');return;}return showFiles(files());},
    'bundle-profile-options':()=>{if(deliveryPurpose!=='linux')openPurpose('linux');const details=document.getElementById('ux-bundle-profile-options');if(details){details.open=true;details.querySelector('summary')?.focus();details.scrollIntoView({block:'nearest'});}},
    'bundle-profile-save':saveProfile,
    'bundle-profile-load':b=>{const current=get(),c=B.normalize(current.bundleConfig),profile=c.profiles[Number(b.dataset.id)],r=D.plan(current,profile.defineConfig,P),oldErrors=C.validate(current).filter(x=>x.severity==='error').length,newErrors=C.validate(r.project).filter(x=>x.severity==='error').length;r.changes=[...(r.defineChanges||[]).map(x=>x.name+'：'+x.before+' → '+x.after),...(r.changes||[]),'接線需修正項目：'+oldErrors+' → '+newErrors+'。既有接線保留，套用後可繼續修正。'];applyPlan('核對組態切換：'+profile.name,r,'bundle');},
    'bundle-profile-remove':b=>{const p=A.clone(get()),c=B.normalize(p.bundleConfig),i=Number(b.dataset.id);h.openDialog('移除組態快照 '+c.profiles[i].name,'<p>只移除此保存的快照，目前 Defines 設定不變。<\/p>','移除快照',()=>{c.profiles.splice(i,1);p.bundleConfig=c;h.commit(()=>h.setProject(p,'bundle'));h.dialog.close();});},
    'bundle-download':()=>{const list=files();h.download(get().top+'-design.zip',B.zip(list),'application/zip');h.toast('已送出 ZIP 下載；請確認瀏覽器已保存。Linux 產生／編譯／模擬仍待驗證。');},
    'bundle-readme':()=>{const list=files();return showFiles(list,list.findIndex(f=>f.path==='README.md'));},
    'bundle-mode-toggle':()=>h.commit(()=>{const p=A.clone(get()),c=B.normalize(p.bundleConfig);c.dualMode=!c.dualMode;p.bundleConfig=c;h.setProject(p,'bundle');}),
    'bundle-file-preview':b=>showFiles(files(),Number(b.dataset.id)),
    'bundle-file-download':b=>{const f=files()[Number(b.dataset.id)];h.download(f.path.split('/').pop(),f.text);h.toast('已送出下載；完整相對路徑為 '+f.path);},
  };
  return {start,banner,bundle,actions,applyPlan,normalTopFile,emptyFiles,showFiles,selectPurpose,deliverySummary,purposeLabel:()=>purposes[deliveryPurpose]};
};
})(typeof globalThis!=='undefined'?globalThis:this);
