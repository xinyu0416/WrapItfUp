
/* WrapItfUp workspace controls. One set of actions for all Top views. */
(function(root){
'use strict';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
 select:'M4 3l6 18 2.8-7.7L21 10 4 3z',
 map:'M2 7h7v10H2zM15 7h7v10h-7zM9 12h6',groups:'M3 3h18v18H3zM7 7h4v4H7zM15 7h2M15 11h2M7 15h10M7 18h10',
 chip:'M5 5h14v14H5zM9 9h6v6H9zM8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3M19 8h3m-3 4h3m-3 4h3',
 block:'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM8 12h8m-4-4v8',
 quick:'M13 2L4 14h7l-1 8 10-13h-7z',connect:'M7 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM7 12h14m-5-5 5 5-5 5',
 external:'M12 3h8v18h-8M2 12h13m-5-5 5 5-5 5',
 arrange:'M9 2h6v5H9zM2 17h6v5H2zM16 17h6v5h-6zM12 7v5m-7 5v-5h14v5',
 modules:'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
 export:'M12 16V3m-5 5 5-5 5 5M3 14v6h18v-6',
 rename:'M3 21l1-5L17 3a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20zM15 5l4 4',
 copy:'M8 8h13v13H8zM16 5V3H3v13h2',
 delete:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
 enter:'M4 10V4h16v16H4v-3m-2-5h13m-5-5 5 5-5 5',
 details:'M3 4h18v16H3zM13 4v16M16 9h2m-2 4h2',
 reverse:'M3 8h17l-4-4M21 16H4l4 4',both:'M2 12h20M7 7l-5 5 5 5M17 7l5 5-5 5',
 minus:'M5 12h14', plus:'M5 12h14M12 5v14',chevron:'M6 9l6 6 6-6',layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
 folder:'M3 6V4h7l3 3h8v12H3z',close:'M6 6l12 12M18 6 6 18',
 settings:'M3 6h7m4 0h7M3 12h12m4 0h2M3 18h3m4 0h11M10 4h4v4h-4zM15 10h4v4h-4zM6 16h4v4H6z',
 recent:'M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l4 3',
 language:'M3 5h10M8 2v3M5 8l6 7m0-10c0 5-4 10-8 12M12 21l5-13 5 13m-8-4h6',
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
 top:'M3 4h18v16H3zM7 8h4v8H7zm8 2h2v4h-2z',add:'M12 4v16M4 12h16',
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
const zh=(a,b)=>root.document?.documentElement.lang==='en'?b:a;
function designNav(name,active,view,context={}){
 const table=['connections','nets','assigns','ports'].includes(context.tab);
 const current=view==='diagram'?'wb-graph':context.tab==='groupGraph'?'group-view':context.tab==='system'?'system-view':
  table?'graph-table':['graph','pairGraph'].includes(context.tab)?'wb-graph':'';
 const items=[['group-view','架構','Architecture','map'],['system-view','分組','Groups','groups'],['wb-graph','接腳','Pins','chip'],['graph-table','表格','Table','table']];
 return '<nav class="view-switch" aria-label="'+zh('檢視','Views')+'">'+items.map(([id,t,en,i])=>command(id,zh(t,en),i,'',selected(current===id)+' data-switch-view '+(context.readOnly&&id!=='group-view'?'disabled':''))).join('')+'</nav>';
}
function toolbox({tool='s',drawing=true,open=false,locked=false,readOnly=false}={}){
 const t=(a,cn,en,k,i,disabled=false,active=false)=>command(a,'<span>'+zh(cn,en)+(k?' <kbd>'+k+'</kbd>':'')+'</span>',i,'', (['tool-select','tool-connect'].includes(a)?' data-tool168="'+(a==='tool-select'?'s':'a')+'"':'')+(disabled?' disabled':'')+(active?' aria-pressed="true"':'')+(k?' aria-keyshortcuts="'+k+'"':'')+(a==='rail-toggle'?' aria-expanded="'+open+'"':''));
 return '<nav class="tool-stack" aria-label="'+zh('畫圖工具','Drawing tools')+'">'+
  t('tool-select','選取','Select','S','select',!drawing,drawing&&tool==='s')+
  t('arch-add','方塊','Block','B','block',locked||!drawing)+
  t('tool-connect','連線','Wire','A','connect',locked||!drawing,drawing&&tool==='a')+
  t('arch-top','對外接腳','Top pin','','external',locked||!drawing)+
  '<hr>'+t('import-rtl','匯入 RTL','Import RTL','','download',readOnly)+t('reset-layout','自動排列','Arrange','','arrange',!drawing)+
  '<div class="tool-spacer"></div>'+t('rail-toggle','模組清單','Modules','','modules',false,open)+t('help-menu','說明','Help','','help')+'</nav>';
}
function welcome(){
 const card=(id,iconKey,title,copy)=>command(id,'<strong>'+title+'</strong><span>'+copy+'</span>',iconKey,'welcome-card');
 return '<div class="welcome"><section><h1>'+zh('要從哪裡開始？','Where would you like to start?')+'</h1><div class="welcome-options">'+
  card('import-rtl','download',zh('匯入 RTL','Import RTL'),zh('從 .v 或 .sv 原始檔讀取模組與接線, 自動畫出架構圖.','Choose .v or .sv files to draw an architecture diagram.'))+
  card('start-blank','block',zh('從空白開始畫','Start from scratch'),zh('雙擊空白處加方塊，從方塊邊緣拖出連線','Double-click the canvas to add a block. Drag from its edge to connect.'))+
  card('example-drawing','map',zh('看一個範例','Explore an example'),zh('在獨立畫布打開完整範本, 不會改到你的工程.','Open a complete example on a separate canvas. Your drawing stays intact.'))+
  '</div>'+command('load',zh('或開啟之前存的專案','Open a saved project')+' <kbd>Ctrl+O</kbd>','','welcome-load')+'</section></div>';
}
function finder(){
 return command('tool-directory','<span>找功能</span><kbd>Ctrl K</kbd>','search','wiu-finder','title="搜尋功能或工程用語 · Ctrl+K" aria-label="找功能" aria-keyshortcuts="Control+k Meta+k"');
}
function tabs(active,scoped=false,multi=false){
 const pair=active==='pairGraph',table=['table','multi','cards','nets','assigns','ports'].includes(active);
 const range=command(scoped?'clear-filters':pair?'wb-graph':'pair-view',scoped||pair?'顯示全部':'只看兩端','focus','wiu-range','title="選兩個方塊或圖框, 只看兩端接腳"');
 if(table){
   const entries=[['table',zh('表格','Table')],['multi','多埠並排'],['cards','逐一接線'],['nets','內部接線'],['assigns','訊號運算'],['ports','對外接腳']];
   return '<nav class="table-mode169" aria-label="表格檢視"><select data-table169 aria-label="切換表格">'+entries.map(([key,s])=>'<option value="'+key+'"'+(key===active?' selected':'')+(key==='multi'&&!multi?' disabled':'')+'>'+s+(key==='multi'&&!multi?' (需同模組副本)':'')+'</option>').join('')+'</select>'+(active==='table'?range:'')+'</nav>';
 }
 return range;
}
function drawingCommands(empty=false){
 return [['copy',zh('複製圖片','Copy image'),'copy'],['png','PNG'],['svg','SVG'],['visio','Visio']].map(([k,t,i])=>command('view-output',t,i,'','data-output="'+k+'"'+(empty?' disabled':''))).join('');
}
function statusText(state){
 if(state.pendingEdit||state.draftStatus==='failed')return '';
 if(state.example)return '';
    if(state.practice)return zh('練習中','Practice');
 if(state.draftStatus==='pending')return zh('暫存中','Saving');
 return state.draftStatus==='saved'?zh('已自動暫存','Autosaved'):'';
}
function header(o){
 const {working,history={},save={},practice,design,version,bodyName,readOnly,empty}=o;
 const brand='<span class="product-mark" title="WrapItfUp '+escape(version)+'" aria-label="WrapItfUp '+escape(version)+'">W</span>';
 const language=command('language',zh('語言 · English','Language · 繁體中文'),'language','studio-lang','aria-label="Switch workspace language"');
 if(!working)return '<div class="wiu-main home-nav">'+brand+finder()+language+command('help-menu',zh('說明','Help'),'help')+'</div>';
 const hist=(a,t)=>command(a,'',a,'history-key','aria-label="'+t+'" title="'+escape(t+(history[a]?' '+history[a].label:''))+'" '+(history[a]?'':'disabled'));
 const leave=practice&&!save.example?command('wb-practice-exit',zh('退出練習','Exit practice'),'back'):'';
 const project=menu(zh('專案','Project')+icon('chevron'),
   (o.nested?command('h-uses',zh('所有使用路徑','Usage paths'),'tree')+command('h-root',zh('回到最外層','Back to root'),'back'):'')+
   command('load',zh('開啟','Open')+'<kbd>Ctrl+O</kbd>','folder')+command('ux-new',zh('開新圖','New drawing'),'add')+
   command('recent-drafts',zh('最近草稿','Recent drafts'),'recent')+
   (practice?leave:command('demo',zh('範例','Example'),'map'))+
   command('settings',zh('設定','Settings'),'settings')+language,'wiu-project');
 const output=menu(icon('export')+zh('匯出','Export')+icon('chevron'),drawingCommands(empty)+
    (readOnly?'':command('delivery-rtl','RTL'))+command('more-formats',zh('更多格式…','More formats…'),'more'),'wiu-output-menu');
 const alert=save.draftStatus==='failed'?zh('草稿暫存失敗','Save failed'):save.pendingEdit?zh('欄位待套用','Editing'):'';
 const check=readOnly||empty?'':command('review-queue',zh('檢查','Check'),o.errorCount?'warn':'check',o.errorCount?'wiu-issues':'wiu-pass','title="'+escape(o.checkTitle||'')+'" aria-label="'+escape(o.checkTitle||zh('接線檢查','Check wiring'))+'"');
 const saveBtn=command(practice?'wb-practice-save':'save',practice?zh('另存','Save as'):zh('儲存','Save'),'save','wiu-save','title="'+escape(o.saveText)+' · Ctrl+S"');
 return '<div class="wiu-main"><div class="project-cluster">'+brand+project+'<div class="drawing-name">'+bodyName+'</div>'+
   '<span class="r118-save-status" title="'+escape(o.saveText)+'">'+statusText(save)+'</span><strong class="r134-save-alert" role="status" '+(alert?'':'hidden')+'>'+alert+'</strong>'+
   '<div class="history-keys" data-universal-history>'+hist('undo',zh('復原','Undo'))+hist('redo',zh('重做','Redo'))+'</div></div>'+
   designNav('',null,o.diagram?'diagram':'assembly',o)+'<div class="file-cluster">'+
   (design?'':command('stage-design',zh('返回','Return'),'back'))+
   command('search-view',zh('搜尋','Search'),'search','','title="Ctrl+F"')+check+saveBtn+output+'</div></div>';
}
function moreFormats({nested,readOnly,hasBodies,sheet,child}){
 const row=(action,label,desc,extra='')=>command(action,'<strong>'+label+'</strong><span>'+desc+'</span>','','format-option',extra);
 const picture=(format,label,hint)=>row('view-output',label,hint,'data-output="'+format+'"');
 const pin=zh('接腳','Pins');
 const list=[
  picture('vbs','Visio · VBS',zh('在裝有 Visio 的 Windows 上執行指令碼建立圖面.','Generate the drawing using Visio on Windows.')),
  picture('slide',zh('簡報 16:9','Slides 16:9'),zh('預覽投影片比例並分頁輸出.','Preview and export paginated slides.')),
  hasBodies?picture('visioAll',zh('Visio · 全部階層','Visio · All levels'),zh('各層分頁, 保留可編輯圖形.','Editable shapes on separate pages.')):'',
  picture(hasBodies?'visioImageAll':'visioImage',zh('Visio · 圖片版','Visio · Picture'),zh('以圖片保留原始外觀.','Keep the appearance as an image.'))
 ];
 if(!readOnly){
  if(!nested)list.push(row('delivery-org','org',zh('下載供 gen_top 使用的組裝定義.','Download assembly definitions for gen_top.')),row('delivery-empty','Empty',zh('輸出保留接腳的空模組.','Export empty modules with their ports.')),row('bundle-open',zh('Linux 工作包','Linux package'),zh('整理來源檔、設定與執行指令.','Bundle source files, settings and commands.')));
  list.push(row('canvas-vbs',(sheet?zh('介面','Interface'):pin)+' · VBS',zh('輸出目前的接腳與接線細節.','Export the pin-level drawing.')));
  if(!sheet){
    if(hasBodies)list.push(row('atlas-vbs',pin+' · VBS',zh('每個階層一頁.','One page per level.')));
    if(!nested)list.push(row('graph-visio',zh('固定圖形','Fixed shapes'),zh('固定接腳位置與線段.','Keep pin positions and wire segments.')),row('graph-visio-routed-legacy',zh('分段走線','Segments'),zh('逐段輸出接腳走線.','Output individual routed segments.')),row('graph-visio-native',zh('直連比較','Direct links'),zh('比較直連與繞線結果.','Compare direct and routed links.')));
  }else{
    for(const ext of ['png','svg','pdf'])list.push(row('canvas-format',ext.toUpperCase(),zh('輸出目前的模組介面圖.','Export the current interface sheet.'),'data-format="'+ext+'"'));
    if(child)list.push(row('wb-child-rtl',zh('完整子模組 RTL','Submodule RTL'),zh('匯出子模組的 RTL 原始碼.','Export the submodule source.')));
  }
 }
 return '<div class="format-list">'+list.join('')+'</div>';
}
function settings(info={},target='sources'){
 const items=[
  ['sources',zh('來源檔案','Sources'),tab('sources',zh('檢視來源檔案','View sources')),info.sources],
  ['modules',zh('參數覆寫','Parameters'),tab('modules',zh('編輯方塊與參數覆寫','Edit blocks and overrides')),info.modules],
  ['defines','Defines',tab('defines',zh('編輯 Defines','Edit defines')),info.defines],
  ['profiles',zh('具名組態','Profiles'),command('config-profiles',zh('管理具名組態','Manage profiles')),info.profiles],
  ['advanced','org',tab('advanced',zh('編輯 org 設定','Edit org settings')),info.org],
  ['history',zh('操作紀錄','History'),command('history-open',zh('復原與重做','Undo and redo'))+command('recent-download',zh('最近匯出與重試','Export history and retry')),info.history],
  ['mcp','MCP',command('ai-panel',zh('開啟 AI 接線助手','Open wiring assistant')),zh('透過本機 MCP 工具檢查或調整工程.','Inspect or edit a drawing with local MCP tools.')],
  ['tools',zh('其他功能','Other tools'),command('tool-directory',zh('找功能','Find a tool')+'　Ctrl+K')+command('project-name',zh('修改圖名','Rename drawing'))+command('ux-home',zh('設計起點與範例','Start and examples')),info.version]
 ].filter(([id])=>info.readOnly?['history','tools'].includes(id):info.nested?!['sources','defines','advanced','profiles'].includes(id):true);
 const active=items.find(i=>i[0]===target)||items[0];
 return '<div class="project-settings"><nav aria-label="'+zh('設定分類','Setting categories')+'">'+items.map(([key,name])=>'<button data-pref="'+key+'" '+selected(key===active[0])+'>'+name+'</button>').join('')+
 '</nav><section><h3>'+active[1]+'</h3><div class="settings-actions">'+active[2]+'</div><div class="settings-summary">'+escape(active[3])+'</div></section></div>';
}
function graphToolbar({add,connect,groupOptions,multi,layout,instanceSelect,routingStatus}){
 const options='<strong>編輯</strong>'+command('graph-replace','尋找與取代　Ctrl+H')+
 ['cut','copy','paste','duplicate','delete'].map((a,i)=>command('graph-tool',['剪下','複製','貼上','建立副本','刪除'][i],'','',`data-command="${a}" data-r116-edit="${a}" data-r116-graph="true"`)).join('')+
 '<strong>追蹤</strong>'+groupOptions+command('group-match','分組接腳配對')+instanceSelect+command('graph-instance-params','名稱與參數覆寫')+command('workspace-focus','專注編輯');
 return `<div class="wb-canvas-head r82-toolbar wiu-graph-tools" data-r120="1">${tabs('graph',false,multi)}${add}${command('graph-find','找訊號','search','wiu-search','title="搜尋目前的圖 Ctrl+F"')}${connect}<i class="work-separator"></i>${command('graph-optimize','自動走線','route','wiu-auto-route','title="先預覽自動走線結果，確認後才套用"')}${layout}${command('rtl-preview-toggle','RTL 預覽')}${menu('更多',options)}${command('workspace-present','','fit','wiu-symbol','title="展示目前畫面 F5" aria-label="全螢幕展示"')}${routingStatus||''}</div>`;
}
root.WIUWorkspaceView={drawingCommands,header,tabs,designNav,toolbox,settings,welcome,moreFormats,statusText,finder,graphToolbar,command,icon};
if(typeof module==='object')module.exports=root.WIUWorkspaceView;
})(globalThis);
