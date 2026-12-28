
/* WrapItfUp workspace controls. One set of actions for all Top views. */
(function(root){
'use strict';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
 map:'M2 8h6v8H2zM16 8h6v8h-6zM8 12h8m-3-3 3 3-3 3',
 screen:'M3 4h18v13H3zM12 17v4m-4 0h8M9 8l6 3-6 3z',
 expand:'M3 4h7v6H3zM14 4h7v6h-7zM3 14h7v6H3zM14 14h7v6h-7z',
 filter:'M3 5h18l-7 8v5l-4 2v-7z',
 table:'M3 4h18v16H3zM3 9h18M3 14h18M9 9v11M15 9v11',
 ports:'M4 4h6v16H4zM14 4h6v16h-6zM4 9h6m4 0h6M4 14h6m4 0h6',
 tree:'M8 3h8v5H8zM3 16h7v5H3zM14 16h7v5h-7zM12 8v4m-6 4v-4h12v4',
 route:'M2 6h4v4H2zM18 14h4v4h-4zM6 8h6v8h6M17 4v5m-2.5-2.5h5',
 panel:'M3 4h18v16H3zM9 4v16', undo:'M9 5L3 10l6 5M3 10h10a7 7 0 0 1 7 8', redo:'M15 5l6 5-6 5m6-5H11a7 7 0 0 0-7 8',
 save:'M4 3h13l4 4v14H3V3zM7 3v6h9V3M7 21v-8h10v8',download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 check:'M4 12l5 5L20 6',warn:'M12 3 2 21h20L12 3zM12 10v4m0 3v.1',link:'M3 5h6v6H3zM15 13h6v6h-6zM9 8h4v8h2',
 block:'M5 5h14v14H5zM2 9h3m-3 6h3m14-6h3m-3 6h3',top:'M3 4h18v16H3zM7 8h4v8H7zm8 2h2v4h-2z',add:'M12 4v16M4 12h16',
 help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 4 3l-1 1v1m0 3v.2',
 focus:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M7 9h4v6H7zm7 0h3v6h-3z',
 search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0m-2 6 5 5',fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
 go:'M4 12h16m-6-6 6 6-6 6',back:'M20 12H4m6-6-6 6 6 6',more:'M4 12h.5M12 12h.5M20 12h.5'
};
const icon=k=>paths[k]?`<svg class="wiu-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[k]}"/></svg>`:'';
const command=(a,t,i='',cls='',extra='')=>`<button type="button" data-action="${a}" class="${cls}" ${extra}>${icon(i)}${t}</button>`;
const menu=(name,body,cls='')=>`<details class="r69-menu ${cls}"><summary>${name}</summary><div>${body}</div></details>`;
const tab=(id,name)=>`<button data-tab="${id}">${name}</button>`;
const selected=active=>active?' aria-current="page"':'';
const logo=`<svg class="wiu-logo" aria-hidden="true" viewBox="0 0 32 32"><rect x="1" y="1" width="30" height="30" rx="8" fill="#006e66"/><path d="M7 10h6v12h6V10h6" fill="none" stroke="#fff" stroke-width="2.5"/><circle cx="7" cy="10" r="2.3" fill="white"/><circle cx="25" cy="10" r="2.3" fill="white"/></svg>`;
// The same view switch lives in the project rail or above the canvas on narrow screens.
function destinations(active,multi=false,rail=false){
 const pages=[
  ['group-view','架構圖','map','看 Top 分組、方塊連線與位寬, 點分組查訊號',['groupGraph']],
  [active==='pairGraph'&&!rail?'pair-view':'wb-graph','接線圖','link','查看接腳與實際接線',['graph','pairGraph']],
  ['graph-table','接線表','table','查找與批次修改接線',['table']],
  ...(multi?[['ports-view','多埠並排','ports','並排編輯同一模組的多個方塊',['multi']]]:[])
 ];
 return pages.map(([id,label,symbol,hint,views])=>(rail&&id==='graph-table'?'</div><div class="view-set tables"><b>表</b>':'')+command(id,label+(rail&&id==='group-view'?'<small>Top 介面</small>':''),rail?symbol:'',rail?'wiu-rail-primary':'',selected(views.includes(active))+' title="'+hint+'"')).join('');
}
function designNav(name,active,view,context={}){
 const table=view!=='diagram'&&['connections','nets','assigns','ports'].includes(context.tab);
 return '<nav class="wiu-design-nav main169" aria-label="設計檢視">'+
  command('group-view','圖','map','wiu-rail-primary',selected(!table)+' title="架構圖 · 更多可切換系統分組與接腳級接線"')+
  command('graph-table','表','table','wiu-rail-primary',selected(table)+' title="接線表 · 多埠、逐一與內部接線"')+'</nav>';
}
function finder(){
 return command('tool-directory','<span>找功能</span><kbd>Ctrl K</kbd>','search','wiu-finder','title="搜尋功能或工程用語 · Ctrl+K" aria-label="找功能" aria-keyshortcuts="Control+k Meta+k"');
}
function tabs(active,scoped=false,multi=false){
 const pair=active==='pairGraph',table=['table','multi','cards','nets','assigns','ports'].includes(active);
 const range=command(scoped?'clear-filters':pair?'wb-graph':'pair-view',scoped||pair?'顯示全部':'只看兩端','focus','wiu-range','title="選兩個方塊或圖框, 只看兩端接腳"');
 if(table){
   const entries=[['table','接線表'],['multi','多埠並排'],['cards','逐一接線'],['nets','內部接線'],['assigns','訊號運算'],['ports','對外接腳']];
   return '<nav class="table-mode169" aria-label="表格檢視"><select data-table169 aria-label="切換表格">'+entries.map(([key,s])=>'<option value="'+key+'"'+(key===active?' selected':'')+(key==='multi'&&!multi?' disabled':'')+'>'+s+(key==='multi'&&!multi?' (需同模組副本)':'')+'</option>').join('')+'</select>'+(active==='table'?range:'')+'</nav>';
 }
 return '<nav class="wiu-top-tabs" aria-label="圖面檢視"><div class="wiu-segment">'+command('group-view','架構圖','','',selected(active==='groupGraph'))+command('graph-table','接線表')+'</div>'+range+'</nav>';
}
function pictureVisio(all){
 return command('view-output',all?'Visio · 圖片版 (全部階層)':'Visio · 圖片版','','','data-output="'+(all?'visioImageAll':'visioImage')+'"');
}
function drawingCommands(view){
 if(view!=='groupGraph'&&view!=='system')return '';
 return [['copy','複製圖片'],['png','PNG'],['svg','SVG'],['visio','Visio · .vsdx']].map(([k,t])=>command('view-output',t,'','','data-output="'+k+'"')).join('');
}
function header(o){
 const {working,diagram,history,save,practice,railOpen,design,errorCount,target,config,version,bodyName}=o;
 const brand=`<span class="ux-brand"><span class="wiu-logo-mark">${logo}</span><b>Wrap<span>Itf</span>Up</b><span class="ux-version">${escape(version.replace('Public ','').replace('Local ',''))}</span></span>`;
 const lang='<button type="button" class="studio-lang" title="Switch workspace language" aria-label="Switch workspace language">EN</button>';
 const help=command('help-menu','','help','wiu-symbol','aria-label="說明與練習" title="說明與練習"');
 if(!working)return `<div class="r118-header-main wiu-main">${brand}<span class="wiu-fill"></span>${finder()+lang+help}</div>`;
 const historyBtn=(a,t)=>command(a,'',a,'wiu-symbol',`aria-label="${t}" title="${escape(history[a]?t+' '+history[a].label+' · '+(history[a].scopeName||history[a].scope):'目前沒有可'+t+'的操作')}" ${history[a]?'':'disabled'}`);
 const returns=design?command('rail-toggle','','panel','wiu-symbol',`aria-label="模組列表" title="顯示或隱藏模組列表" aria-expanded="${railOpen}"`):command('stage-design','回設計','back','wiu-return');
 const advanced=body=>'<details class="more-menu169"><summary>進階</summary><div>'+body+'</div></details>';
 const projectMenu=o.readOnly?menu('專案',command('ux-new','開新圖')+command('recent-drafts','最近草稿')+command('recent-download','最近匯出與重試'),'wiu-project'):menu('專案',
    command('load','開啟專案或圖檔　Ctrl+O')+command('ux-new','開新圖')+command('recent-drafts','最近草稿')+command('project-name','修改圖名')+
    (practice?command('wb-practice-save','另存為我的專案')+command('wb-practice-exit','退出練習'):'')+
    advanced('<strong>設計資料</strong>'+tab('sources','來源檔案')+tab('modules','方塊與參數覆寫')+tab('defines','Defines　'+escape(config))+command('config-profiles','具名組態')+tab('advanced','org 設定')+
     command('history-open','操作紀錄')+command('recent-download','最近匯出與重試')+command('tool-directory','找功能　Ctrl+K')+command('ai-panel','AI 接線助手 · MCP')+
     command('demo','完整範本')+command('ux-home','設計起點與範例'))+
    '<p class="r118-save-status r118-menu-note">'+escape(o.saveText)+'</p>','wiu-project');
 const isSheet=target.kind==='diagram';
 const pictures=isSheet?['png','svg','pdf'].map(x=>command('canvas-format',x.toUpperCase()+' 圖檔','','','data-format="'+x+'"')).join('')+(o.child?command('wb-child-rtl','完整子模組 RTL'):''):
 command('graph-visio','固定圖形')+command('graph-visio-routed-legacy','分段走線')+command('graph-visio-native','直連比較');
 const drawing=!isSheet&&['system','groupGraph'].includes(o.tab);
 const current=drawing?drawingCommands(o.tab):'';
 const files='<strong>'+(isSheet?'模組介面圖':'接腳級接線圖')+'</strong>'+command('canvas-vbs',(isSheet?'介面':'接線圖')+' VBS','download','','title="下載 '+escape(target.name)+' VBS"')+
    (!isSheet&&o.hasBodies?command('atlas-vbs','接線圖 VBS · 全部階層'):'')+(isSheet?pictures:'<details class="wire-variants"><summary>其他接線圖選項</summary><div>'+pictures+'</div></details>');
 const engineering=command('delivery-org','org')+command('delivery-empty','Empty')+command('bundle-open','Linux 工作包');
 const slides=command('view-output','簡報 16:9','','','data-output="slide"');
 const visioAdvanced=(o.hasBodies?command('view-output','Visio · 全部階層 (.vsdx)','','','data-output="visioAll"'):'')+
   (drawing?pictureVisio(!!o.hasBodies)+command('view-output','Visio · VBS','','','data-output="vbs"')+slides:'');
 const output=o.readOnly?menu('匯出',current+advanced(visioAdvanced),'wiu-output-menu'):menu('匯出',current+command('delivery-rtl','RTL')+
    advanced(visioAdvanced+engineering+files),'wiu-output-menu');
 const alert=save.draftStatus==='failed'?'草稿暫存失敗':save.pendingEdit?'欄位待套用':'';
 const check=o.readOnly?'':command('review-queue',o.checkLabel||'接線檢查 '+errorCount,errorCount?'warn':'check',errorCount?'wiu-issues':'wiu-pass','aria-label="'+escape(o.checkTitle||'接線檢查')+'" title="'+escape(o.checkTitle||'接線檢查')+'"');
 const saveBtn=command(practice?'wb-practice-save':'save',practice?'另存專案':'儲存','save','wiu-save',`aria-label="${practice?'另存為我的專案':'儲存專案'}" title="${escape(o.saveText)} · 下載完整專案 .wiu.json · Ctrl+S"`);
 return `<div class="r118-header-main wiu-main">${returns}${brand}${projectMenu}<div class="r118-breadcrumb">${bodyName}</div><div class="r118-history" data-universal-history>${historyBtn('undo','復原')+historyBtn('redo','重做')}</div>${practice?command('wb-practice-exit','退出練習','','wiu-practice','title="練習不寫入你的草稿，按此回到原專案"'):''}<strong class="r134-save-alert" role="status" ${alert?'':'hidden'}>${escape(alert)}</strong><div class="r69-global-tools">${check+saveBtn}${output}${lang+help}</div></div>`;
}
function graphToolbar({add,connect,groupOptions,multi,layout,instanceSelect,routingStatus}){
 const options='<strong>編輯</strong>'+command('graph-replace','尋找與取代　Ctrl+H')+
 ['cut','copy','paste','duplicate','delete'].map((a,i)=>command('graph-tool',['剪下','複製','貼上','建立副本','刪除'][i],'','',`data-command="${a}" data-r116-edit="${a}" data-r116-graph="true"`)).join('')+
 '<strong>追蹤</strong>'+groupOptions+command('group-match','分組接腳配對')+instanceSelect+command('graph-instance-params','名稱與參數覆寫')+command('workspace-focus','專注編輯');
 return `<div class="wb-canvas-head r82-toolbar wiu-graph-tools" data-r120="1">${tabs('graph',false,multi)}${add}${command('graph-find','找訊號','search','wiu-search','title="搜尋目前的圖 Ctrl+F"')}${connect}<i class="work-separator"></i>${command('graph-optimize','自動走線','route','wiu-auto-route','title="先預覽自動走線結果，確認後才套用"')}${layout}${command('rtl-preview-toggle','RTL 預覽')}${menu('更多',options)}${command('workspace-present','','fit','wiu-symbol','title="展示目前畫面 F5" aria-label="全螢幕展示"')}${routingStatus||''}</div>`;
}
root.WIUWorkspaceView={drawingCommands,pictureVisio,header,tabs,destinations,designNav,finder,graphToolbar,command,icon};
if(typeof module==='object')module.exports=root.WIUWorkspaceView;
})(globalThis);
