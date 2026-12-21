
/* WrapItfUp workspace controls. One set of actions for all Top views. */
(function(root){
'use strict';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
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
  ['group-view','架構圖','tree','看模組關係、追蹤介面與階層',['groupGraph','system']],
  [active==='pairGraph'&&!rail?'pair-view':'wb-graph','接線圖','link','查看接腳與實際接線',['graph','pairGraph']],
  ['graph-table','接線表','table','查找與批次修改接線',['table']],
  ...(multi?[['ports-view','多埠並排','ports','並排編輯同一模組的多個實例',['multi']]]:[])
 ];
 return pages.map(([id,label,symbol,hint,views])=>command(id,label,rail?symbol:'',rail?'wiu-rail-primary':'',selected(views.includes(active))+' title="'+hint+'"')).join('');
}
function designNav(name,active,view,context={}){
 const table=context.multi&&context.connectionView==='multi'?'multi':'table';
 const current=view==='diagram'?'sheet':context.tab==='connections'?table:context.tab;
 const label=escape(name);
 const ports=context.nested?'<button data-tab="ports" class="wiu-rail-primary">'+icon('top')+'邊界接腳</button>':
   command('wb-open','Top 對外接腳','top','wiu-rail-primary','data-id="top"'+selected(current==='sheet'&&active==='top'));
 return `<nav class="wiu-design-nav" aria-label="設計檢視">
   <div class="wiu-top-label"><span>${context.nested?'本層':'TOP'}</span><b title="${label}">${label}</b></div>
   ${destinations(current,!!context.multi,true)}${ports}
 </nav>`;
}
function finder(){
 return command('tool-directory','<span>找功能</span><kbd>Ctrl K</kbd>','search','wiu-finder','title="搜尋功能或工程用語 · Ctrl+K" aria-label="找功能" aria-keyshortcuts="Control+k Meta+k"');
}
function tabs(active,scoped=false,multi=false){
 const tablePair=active==='table'&&scoped,pair=active==='pairGraph'||tablePair;
 const rangeAction=tablePair?'clear-filters':pair?'wb-graph':'pair-view';
 const rangeHelp=tablePair?'移除範圍與篩選，顯示完整接線表':pair?'回到完整 Top 接線圖':'選兩個實例，或 Top 外框與一個實例';
 return `<nav class="wiu-top-tabs" aria-label="Top 檢視"><div class="wiu-segment">${destinations(active,multi)}${command('wb-open','Top 對外接腳','','wiu-tab-top','data-id="top"')}<button class="wiu-tab-boundary" data-tab="ports">邊界接腳</button></div>${command(rangeAction,pair?'顯示全部':'只看兩端','focus','wiu-range','title="'+rangeHelp+'"')}</nav>`;
}
function header(o){
 const {working,diagram,history,save,practice,railOpen,design,errorCount,target,config,version,bodyName}=o;
 const brand=`<button class="ux-brand" data-nav="home" aria-label="WrapItfUp 首頁">${logo}<b>Wrap<span>Itf</span>Up</b><span class="ux-version">${escape(version.replace('Public ',''))}</span></button>`;
 const help=command('help-menu','','help','wiu-symbol','aria-label="說明與練習" title="說明與練習"');
 if(!working)return `<div class="r118-header-main wiu-main">${brand}<span class="wiu-fill"></span>${finder()+help}</div>`;
 const historyBtn=(a,t)=>command(a,'',a,'wiu-symbol',`aria-label="${t}" title="${escape(history[a]?t+' '+history[a].label+' · '+(history[a].scopeName||history[a].scope):'目前沒有可'+t+'的操作')}" ${history[a]?'':'disabled'}`);
 const returns=design?command('rail-toggle','','panel','wiu-symbol',`aria-label="模組列表" title="顯示或隱藏模組列表" aria-expanded="${railOpen}"`):command('stage-design','回設計','back','wiu-return');
 const projectMenu=menu('專案',
  command('load','開啟專案或圖檔　Ctrl+O')+command('ux-new','建立新專案')+command('project-name','修改 Top 名稱')+
  command('recent-download','最近匯出與重試')+command('history-open','操作紀錄')+command('ai-panel','AI 接線助手 · MCP')+`<p class="r118-save-status r118-menu-note">${escape(o.saveText)}</p>`+
  '<strong>組態與檔案</strong>'+tab('defines','Defines　'+escape(config))+command('config-profiles','具名組態')+tab('sources','來源檔案')+
  '<strong>學習與說明</strong>'+command('first-wire','試接一條線')+command('demo','完整範本')+
  (practice?command('wb-practice-save','另存為我的專案')+command('wb-practice-exit','退出練習')+command('canvas-vbs',target.kind==='diagram'?'下載介面 VBS':'下載 Top VBS','','wiu-narrow-picture'):'')+command('readme','使用說明'),'wiu-project');
 const isSheet=target.kind==='diagram';
 const pictures=isSheet?['png','svg','pdf'].map(x=>command('canvas-format',x.toUpperCase()+' 圖檔','','','data-format="'+x+'"')).join('')+(o.child?command('wb-child-rtl','完整子模組 RTL'):''):
 (o.hasBodies?command('atlas-vbs','多頁 Visio · 全部階層'):'')+command('graph-visio','固定圖形')+command('graph-visio-routed-legacy','分段走線')+command('graph-visio-native','直連比較');
 const vbs=command('canvas-vbs',(isSheet?'介面':'Top')+' VBS','download','r116-vbs',`title="下載 ${escape(target.name)} ${isSheet?'介面':'完整 Top'} VBS"`)+
 menu('<span aria-hidden="true">⌄</span><span class="wiu-sr">其他圖檔與 VBS 選項</span>',`<strong>${escape(target.name)} · ${isSheet?'介面圖':'完整 Top'}</strong>${pictures}`,'r116-output wiu-picture');
 const alert=save.draftStatus==='failed'?'草稿暫存失敗':save.pendingEdit?'欄位待套用':'';
 const check=command('review-queue',o.checkLabel||'接線檢查 '+errorCount,errorCount?'warn':'check',errorCount?'wiu-issues':'wiu-pass','aria-label="'+escape(o.checkTitle||'接線檢查')+'" title="'+escape(o.checkTitle||'接線檢查')+'"');
 const saveBtn=command(practice?'wb-practice-save':'save',practice?'另存專案':'儲存','save','wiu-save',`aria-label="${practice?'另存為我的專案':'儲存專案'}" title="${escape(o.saveText)} · 下載完整專案 .wiu.json · Ctrl+S"`);
 return `<div class="r118-header-main wiu-main">${returns}${brand}${projectMenu}<div class="r118-breadcrumb">${bodyName}</div><div class="r118-history" data-universal-history>${historyBtn('undo','復原')+historyBtn('redo','重做')}</div>${practice?command('wb-practice-exit','退出練習','','wiu-practice','title="練習不寫入你的草稿，按此回到原專案"'):''}<strong class="r134-save-alert" role="status" ${alert?'':'hidden'}>${escape(alert)}</strong><div class="r69-global-tools">${finder()+check+saveBtn}<div class="wiu-files">${vbs}</div><button class="wiu-export" data-tab="bundle" title="匯出 RTL、org、Empty 或 Linux 工作包">匯出${icon('go')}</button>${help}</div></div>`;
}
function graphToolbar({add,connect,groupOptions,multi,layout,instanceSelect,routingStatus}){
 const options='<strong>編輯</strong>'+command('graph-replace','尋找與取代　Ctrl+H')+
 ['cut','copy','paste','duplicate','delete'].map((a,i)=>command('graph-tool',['剪下','複製','貼上','建立副本','刪除'][i],'','',`data-command="${a}" data-r116-edit="${a}" data-r116-graph="true"`)).join('')+
 '<strong>追蹤</strong>'+groupOptions+command('group-match','群組接腳配對')+instanceSelect+command('graph-instance-params','名稱與參數覆寫')+command('workspace-focus','專注編輯');
 return `<div class="wb-canvas-head r82-toolbar wiu-graph-tools" data-r120="1">${tabs('graph',false,multi)}${add}${command('graph-find','找訊號','search','wiu-search','title="搜尋目前的圖 Ctrl+F"')}${connect}<i class="work-separator"></i>${command('graph-optimize','自動走線','route','wiu-auto-route','title="先預覽自動走線結果，確認後才套用"')}${layout}${command('rtl-preview-toggle','RTL 預覽')}${menu('更多',options)}${command('workspace-present','','fit','wiu-symbol','title="展示目前畫面 F5" aria-label="全螢幕展示"')}${routingStatus||''}</div>`;
}
root.WIUWorkspaceView={header,tabs,destinations,designNav,finder,graphToolbar,command,icon};
if(typeof module==='object')module.exports=root.WIUWorkspaceView;
})(globalThis);
