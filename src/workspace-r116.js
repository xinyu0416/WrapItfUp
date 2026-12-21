/* r120: one contextual toolbar. Existing commands keep their data/history owners. */
(function(root){'use strict';if(!root.document)return;
const d=root.document,$=(s,r=d)=>r.querySelector(s),all=(s,r=d)=>[...r.querySelectorAll(s)];
const dispatch=(action,id)=>root.WIUWorkspaceUI?.dispatch({dataset:{action,...(id?{id}:{})}});
const text=(e,t)=>{if(e&&e.textContent!==t){if(e.getAttribute('aria-label')===e.textContent)e.setAttribute('aria-label',t);e.textContent=t;}};
function button(label,run,title){const e=d.createElement('button');e.type='button';e.className='btn';e.textContent=label;e.title=title||label;e.setAttribute('aria-label',label);e.onclick=run;return e;}
function menu(label,items){const e=d.createElement('details');e.className='r69-menu';const s=d.createElement('summary');s.textContent=label;const p=d.createElement('div');items.filter(Boolean).forEach(x=>p.append(x));e.append(s,p);return e;}
function group(name){const e=d.createElement('div');e.className=name;return e;}
function edit(key,label,graph=false){const b=button(label,()=>{if(key==='find'||key==='replace')root.WIUProjectHost?.findInModule(key);else if(graph)root.WIUGraphCommands?.run(key);else root.WIUPortEditing?.[key]?.();});b.dataset.r116Edit=key;b.dataset.r116Graph=String(graph);return b;}
function focus(){const on=d.body.classList.toggle('r110-focus');all('[data-r110-focus]').forEach(b=>b.setAttribute('aria-pressed',String(on)));root.dispatchEvent(new Event('resize'));}
// A single trigger keeps both sides reachable without six permanent buttons.
function alignmentControl(){
 const labels={top:'靠上',center:'置中',bottom:'靠下'};
 const offsets={top:4,center:8,bottom:12};
 const wrap=group('signal-alignment');
 const trigger=button('訊號對齊',()=>panel.hidden?open():close());
 trigger.id='signal-align-toggle';
 trigger.setAttribute('aria-controls','signal-align-panel');
 trigger.setAttribute('aria-expanded','false');
 trigger.setAttribute('aria-haspopup','dialog');
 const icon=group('signal-align-glyph');icon.setAttribute('aria-hidden','true');
 trigger.prepend(icon);
 const panel=group('signal-align-panel');panel.id='signal-align-panel';panel.hidden=true;
 panel.setAttribute('role','dialog');panel.setAttribute('aria-label','訊號垂直對齊');
 const symbol=(paths)=>'<svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>';
 const choices=[];
 for(const [side,name] of [['left','左側'],['right','右側']]){
  const row=group('signal-align-row'),caption=d.createElement('span'),options=group('signal-align-choices');
  caption.textContent=name;row.setAttribute('role','group');row.setAttribute('aria-label',name+'訊號');
  for(const [mode,label] of Object.entries(labels)){
   const b=button(label,()=>{root.WIUProjectHost.alignSignals(side,mode);update();},name+'整排訊號'+label);
   b.dataset.alignSide=side;b.dataset.alignMode=mode;
   const y=offsets[mode]+(mode==='top'?1:mode==='bottom'?-3:-1);
   b.insertAdjacentHTML('afterbegin',symbol('<path opacity=".45" d="M2 2h16M2 18h16"/><path d="M4 '+y+'h12m-12 3h8m-8 3h10"/>'));
   options.append(b);choices.push(b);
  }
  row.append(caption,options);panel.append(row);
 }
 let prior='';
 function update(){
  const {left='top',right='top'}=root.WIUBridge.signalAlignment();
  if(prior===left+right)return;
  prior=left+right;
  trigger.title='訊號對齊 · 左側'+labels[left]+' / 右側'+labels[right];
  trigger.setAttribute('aria-label',trigger.title);
  icon.innerHTML=symbol('<rect x="6" y="2" width="8" height="16" rx="1.6"/><path d="M1 '+offsets[left]+'h5m-5 4h5M14 '+offsets[right]+'h5m-5 4h5"/>');
  for(const b of choices)b.setAttribute('aria-pressed',String(b.dataset.alignMode===(b.dataset.alignSide==='left'?left:right)));
 }
 function position(){
  if(panel.hidden)return;
  const rect=trigger.getBoundingClientRect();
  if(!rect.width){close();return;}
  // Keep the chooser between the two signal columns when there is room.
  const block=$('#blockOverlay')?.getBoundingClientRect();
  const middle=rect.left+rect.width/2, half=panel.offsetWidth/2;
  const anchor=block?.width?Math.min(middle+half-20,Math.max(middle-half+20,block.left+block.width/2)):middle;
  const x=Math.max(8,Math.min(anchor-half,root.innerWidth-panel.offsetWidth-8));
  panel.style.left=x+'px';
  panel.style.top=Math.max(8,Math.min(rect.bottom+6,root.innerHeight-panel.offsetHeight-8))+'px';
 }
 function close(){panel.hidden=true;trigger.setAttribute('aria-expanded','false');}
 function open(){
  update();panel.hidden=false;trigger.setAttribute('aria-expanded','true');position();
  $('[aria-pressed="true"]',panel)?.focus({preventScroll:true});
 }
 function dismiss(e){if(!panel.hidden&&!wrap.contains(e.target))close();}
 d.addEventListener('pointerdown',dismiss,true);
 d.addEventListener('focusin',dismiss,true);
 d.addEventListener('keydown',e=>{
  if(panel.hidden)return;
  if(e.key==='Escape'){
   e.preventDefault();e.stopImmediatePropagation();close();trigger.focus();return;
  }
  const i=choices.indexOf(e.target);
  if(i<0||e.altKey||e.ctrlKey||e.metaKey)return;
  const move={ArrowLeft:(i%3===0?2:-1),ArrowRight:(i%3===2?-2:1),ArrowUp:i<3?3:-3,ArrowDown:i<3?3:-3}[e.key];
  if(move){e.preventDefault();e.stopImmediatePropagation();choices[i+move].focus();}
 },true);
 root.addEventListener('resize',position);
 wrap.append(trigger,panel);syncAlignment=()=>{update();position();};return wrap;
}
let syncAlignment;
const native=$('.desk-switchbar');
if(native){
 // Reuse controls with editor bindings. Hidden legacy fields remain bridge targets.
 const shelf=group('r120-legacy-tools');shelf.hidden=true;
 shelf.append(...native.children);native.append(shelf);native.classList.add('r120-toolbar');
 const bar=group('r120-work-tools module-tools');
 native.append(bar);
 const views=group('r120-view-switch');views.setAttribute('role','group');views.setAttribute('aria-label','介面編輯檢視');
 for(const [mode,label] of [['diagram','介面圖'],['table','訊號表'],['split','並排']]){
  const b=button(label,()=>root.WIUSignalTable.setMode(mode));
  b.dataset.signalView=mode;b.setAttribute('aria-pressed',String(root.WIUSignalTable?.mode()===mode));views.append(b);
 }
 const back=button('← Top',()=>dispatch('wb-graph'),'返回 Top 接線圖');back.classList.add('wiu-back-top');
 const add=button('＋ 左側接腳',()=>root.WIUSignalTable.addSide('left'),'在左側新增接腳，方向預設為 IN');
 const right=button('＋ 右側接腳',()=>root.WIUSignalTable.addSide('right'),'在右側新增接腳，方向預設為 OUT');
 const gap=button('＋ 間隔',()=>root.WIUSignalTable.spacer(),'在選取列後插入空白間隔，不產生 RTL');
 const grp=$('#addGroupInline');text(grp,'＋ 群組');
 const create=group('module-create');create.append(add,right,gap,grp);
 const props=$('#toggleInspector');text(props,'接腳屬性');props.title='檢視或變更選取接腳的方向、群組、條件與外觀';
 const rtl=$('#r69-diagram-rtl');text(rtl,'RTL 預覽');
 $('#workbench').after($('#rtlPanelResizer'),$('#rtlPanel'));text($('#rtlCopy'),'複製介面宣告');
 rtl.title='展開介面 RTL，複製或下載宣告';
 const preview=$('#toggleArtworkPreview');
 const exitPreview=button('返回編輯',()=>preview.click(),'結束成圖預覽');
 exitPreview.classList.add('module-preview-back');
 const exitFocus=button('結束專注',focus,'Esc 返回一般工作區');
 exitFocus.classList.add('module-focus-back');
 const showGroups=$('#toggleGroups');text(showGroups,'管理群組');
 const focusBtn=button('專注編輯',focus,'收合側欄，Esc 返回');focusBtn.dataset.r110Focus='';
 focusBtn.setAttribute('aria-pressed',String(d.body.classList.contains('r110-focus')));
 const names=$('[data-port-command="names"]');if(names)names.onclick=()=>root.WIUProjectHost.pastePortText();
 const pasteTable=button('貼上表格',()=>root.WIUSignalTable.paste());
 const settings=button('模組設定',()=>dispatch('module-info'),'參數、命名與匯入來源');
 const details=menu('更多',[settings,showGroups,preview,edit('replace','尋找與取代　Ctrl+H'),
   pasteTable,names,edit('paste','貼上接腳　Ctrl+V'),$('#addIfdefInline'),$('#addIfndefInline'),
   focusBtn,button('全螢幕展示　F5',()=>$('#presentBtn')?.click())]);
 const search=edit('find','尋找');search.title='尋找接腳　Ctrl+F';
 const options=group('module-options');options.append(props,rtl,search,details);
 bar.append(back,views,create,alignmentControl(),options);

 // Stable footer. Selection changes never insert a toolbar above either surface.
 const status=$('.desk-status');
 if(status){
  const multiple=$('#r128-multi'),clear=$('#r128-clear');text(clear,'取消選取');
  const selected=group('r121-selection-tools');selected.hidden=true;
  const count=$('#selectionCount');
  const batch=button('整批編輯',()=>root.WIUSignalTable.batch(),'預覽並修改所選接腳');
  batch.dataset.modulePins='';batch.dataset.moduleBatch='';
  const items=[edit('cut','剪下　Ctrl+X'),edit('copy','複製　Ctrl+C'),
   button('移到頂端',()=>root.WIUSignalTable.moveBoundary(false)),
   button('移到底端',()=>root.WIUSignalTable.moveBoundary(true))];
  const caption=d.createElement('strong');caption.className='r118-menu-section';caption.dataset.moduleWave='';
  items.push(caption);
  for(const [value,label] of [['auto','自動依位寬'],['signal','Signal'],['data','Data'],['clock','Clock']]){
   const set=button(label,()=>root.WIUSignalTable.setSelectedWaveType(value));
   set.dataset.modulePins='';items.push(set);
  }
  const del=edit('delete','刪除');del.dataset.r121Delete='';
  selected.append(count,edit('duplicate','建立副本'),batch,menu('選取操作',items),del,clear);
  status.prepend(exitFocus,exitPreview,multiple,selected);
  const zoom=group('r110-native-view');
  const ratio=button('100%',()=>root.WIUBridge.workspaceZoom('read'),'回到可讀比例');ratio.dataset.r118ZoomLabel='';
  const fit=$('#fitBtn');text(fit,'完整圖');
  const locate=button('定位選取',()=>root.WIUBridge.workspaceZoom('selection'));locate.dataset.r121Locate='native';
  const previous=button('返回原視野',()=>root.WIUBridge.returnEditView(),'返回自動放大編輯前的視野');
  previous.dataset.r140EditView='';previous.hidden=true;
  zoom.append(button('−',()=>root.WIUBridge.workspaceZoom('out'),'縮小介面圖'),ratio,
    button('＋',()=>root.WIUBridge.workspaceZoom('in'),'放大介面圖'),fit,locate,previous);
  status.append(zoom);
 }
 // Popover menus are shared by the top bar and footer, including keyboard activation.
 for(const el of [bar,status])el?.addEventListener('click',event=>{
  const m=event.target.closest('button')?.closest('details.r69-menu');
  if(m?.open)m.open=false;
 });
 const meta=$('#signalsPanel .desk-list-meta'),selection=d.createElement('span');
 selection.dataset.r120Selection='';selection.textContent='選取列可批次編輯';meta?.append(selection);
 const hint=d.createElement('small');hint.className='r120-key-hint';hint.textContent='Enter ↓ 下一列　Tab → 下一欄　Alt＋N 新增';
 $('#signalsPanel .desk-panel-header')?.append(hint);
}
// Disclosure state is owned by assembly-ui; never reopen it from an observer.
d.addEventListener('keydown',e=>{if(e.key==='Escape'&&d.body.classList.contains('r110-focus')&&!$('dialog[open]')&&!root.WIUPresentation?.isOpen()&&!e.target.closest('input,textarea,select'))focus();});
let header;const headerSize=new ResizeObserver(entries=>{const h=Math.ceil(entries[0].target.getBoundingClientRect().height);if(h)d.body.style.setProperty('--r116-top',h+'px');});
function sync(){
 syncAlignment?.();
 const h=$('.a-switch');if(h&&h!==header){headerSize.disconnect();headerSize.observe(h);header=h;}
 for(const b of all('[data-r116-edit]')){const key=b.dataset.r116Edit,graph=b.dataset.r116Graph==='true';b.hidden=false;b.disabled=['cut','copy','duplicate','delete','paste'].includes(key)?(graph?!root.WIUGraphCommands?.can(key):key!=='paste'&&!root.WIUPortEditing?.selectionCount()):false;}
 const rows=root.WIUSignalTable?.selection()||[],count=rows.length;
 const selectionBar=$('.desk-status .r121-selection-tools');
 if(selectionBar){
  if(!count){const m=$('details[open]',selectionBar);if(m)m.open=false;}
  selectionBar.hidden=!count;
  selectionBar.parentElement.classList.toggle('has-selected-ports',!!count);
  const pins=rows.filter(r=>String(r.name||'').trim()).length;
  const batch=$('[data-module-batch]',selectionBar);
  if(batch)batch.hidden=pins<2;
  const del=$('[data-r121-delete]',selectionBar);
  if(del){del.title='刪除所選 '+count+' 列';text(del,count>1?'刪除 '+count+' 列':'刪除');}
  text($('[data-module-wave]',selectionBar),'套用波形至所選 '+pins+' 個接腳');
  for(const b of all('[data-module-pins]',selectionBar))b.disabled=!pins;
 }
 for(const b of all('[data-r121-locate]'))b.disabled=b.dataset.r121Locate==='graph'?root.WIUGraphCommands?.selection()?.kind!=='instance':!count;
 root.WIUSignalTable?.syncDrafts?.();
 const previous=$('[data-r140-edit-view]');if(previous)previous.hidden=!root.WIUBridge?.hasEditView?.();
 const scale=root.WIUBridge?.workspaceScale?.();if(Number.isFinite(scale))text($('[data-r118-zoom-label]'),Math.round(scale*100)+'%');

}
d.addEventListener('click',e=>{if(e.target.closest('#issueToggle')&&root.WIUSignalTable?.pending?.().length){e.preventDefault();e.stopImmediatePropagation();root.WIUSignalTable.locateDraft();}},true);
let pending=false;const schedule=()=>{if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;sync();});};new MutationObserver(schedule).observe(d.body,{subtree:true,childList:true,characterData:true});d.addEventListener('click',schedule);d.addEventListener('keyup',schedule);root.addEventListener('wiu-viewport-change',schedule);root.WIUWorkspaceTools={sync};sync();
})(globalThis);
