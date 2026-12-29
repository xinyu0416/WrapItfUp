(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.WIUExperience=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const titles={setup:'建立設計',modules:'放入模組',connections:'完成接線',lesson:'動手完成第一個 Top',check:'檢查設計',export:'取得成果',bundle:'RTL 與外部工具工作包',ports:'對外接腳',nets:'內部接線',assigns:'訊號運算',defines:'條件與位寬',advanced:'進階 org',help:'說明中心'};
  function stage(tab){return ({setup:0,modules:1,connections:2,graph:2,lesson:2,ports:2,nets:2,assigns:2,defines:2,advanced:2,check:3,export:4,bundle:4})[tab]??-1;}
  function heading(kicker,title,description,action=''){return '<div class="ux-page-heading"><div><h2 tabindex="-1">'+esc(title)+'<\/h2><p>'+esc(description)+'<\/p><\/div>'+action+'<\/div>';}
  const topics=[
    {title:'試接一條線',desc:'點兩端的 data 圓點, 看這條線在 Top RTL 中如何連接.',tags:'練習 入門 接腳 pin 接線圖 只看兩端',action:'first-wire',label:'開始試接',level:'練習'},
    {title:'功能導覽',desc:'依照畫面上的操作名稱或工程用語搜尋功能.',tags:'接線表 連線表 架構總覽 模組 實例 instance 新增子模組 只看兩端 define org',action:'tool-directory',label:'搜尋功能',level:'查詢'},
    {title:'用畫布完成 Block、Top 與 Visio',desc:'名稱直接輸入、調整排列、點兩端接線，再看 Top 結構成圖。',tags:'畫布 縮放 拖曳 visio vbs GUI Top group port 快捷鍵',action:'canvas-guide',label:'查看畫布操作',level:'畫布操作'},
    {title:'完整範本：Top I/O 與接線',desc:'兩個一般示範模組已接好；同一份設計可修改、復原並產生 RTL／gen_top／Empty。',tags:'入門 教學 wire port 接線 gen_top empty',action:'wb-practice-intro',label:'開啟完整範本',level:'01 / 入門'},
    {title:'操作說明與支援範圍',desc:'查詢匯入、接線、位寬、保存、限制與驗證狀態。',tags:'README 支援 限制 保存 載入 匯入 匯出',action:'readme',label:'開啟 README',level:'操作參考'},
  ];
  function help(query=''){
    const q=query.trim().toLowerCase(),found=topics.filter(t=>(t.title+' '+t.desc+' '+t.tags).toLowerCase().includes(q));
    return heading('HELP & EXAMPLES','說明與練習','先試接一條線, 再用自己的 RTL 建立設計.')+'<label class="ux-help-search">搜尋主題<input id="ux-help-search" placeholder="搜尋試接、畫布、匯入或匯出" value="'+esc(query)+'"><\/label><div class="ux-help-grid">'+found.map(t=>'<article class="ux-help-card"><span class="ux-kicker">'+t.level+'<\/span><h3>'+t.title+'<\/h3><p>'+t.desc+'<\/p><button data-action="'+t.action+'">'+t.label+' →<\/button><\/article>').join('')+'<\/div>'+(!found.length?'<p class="a-note">沒有符合的主題。<\/p>':'')+'<details class="a-reference-details"><summary>更多工程參考<\/summary><div class="a-actions"><\/div><\/details>';
  }
  function deliveryChoices(kind){return '<div class="ux-delivery-choice" aria-label="選擇產物"><button data-action="ux-delivery" data-kind="company" aria-pressed="'+(kind==='company')+'"><strong>工作包 工作檔案<\/strong><span>建議下載。FPGA／ASIC 雙分支 RTL、org 與執行腳本。<\/span><\/button><button data-action="ux-delivery" data-kind="rtl" aria-pressed="'+(kind==='rtl')+'"><strong>只取目前單一組態 Verilog<\/strong><span>僅下載目前編輯中的 Top；子模組需另外提供。<\/span><\/button><\/div>';}
  function home(p,options={}){
    const exists=options.hasWork||p.modules.length||p.instances.length||p.nets.length;
    return '<main class="ux-home fg-home"><div class="fg-home-content"><div class="fg-home-mark" aria-hidden="true">WIU / TOP ASSEMBLY<\/div><h1>從兩個模組，<br>走完 gen_top 流程。<\/h1><p>Top I/O 與兩個原始模組已完整接好。<br>從正常接線到 Empty 覆寫，最後帶走可執行的工具包。<\/p><div class="fg-home-primary"><button class="a-primary" data-action="'+(exists?'ux-resume':'learning-start')+'">'+(exists?'繼續 '+esc(p.top):'開啟完整範本')+' →<\/button><span>'+(exists?'保留目前的設定，接著做。':'原始兩模組 · 接線 / Empty / 執行交付')+'<\/span><\/div><div class="fg-home-secondary"><button data-action="ux-new">建立我的設計<\/button><button data-action="load">開啟已保存的專案<\/button>'+(exists?'<button data-action="learning-start">開啟完整範本<\/button>':'')+'<\/div><p class="fg-home-note">可透過「說明」查找操作方式. 設計資料留在本機.<\/p><\/div><\/main>';
  }
  function navigation(p,tab){
    const current=tab==='ports'&&!p.instances.length?0:stage(tab);
    return '<nav class="fg-workflow-nav" aria-label="設計流程">'+[['setup','建立設計'],['modules','放入模組'],['connections','完成接線'],['check','檢查設計'],['bundle','取得成果']].map(([id,label],i)=>'<button data-tab="'+id+'"'+(current===i?' aria-current="step"':'')+'><span>'+(i+1)+'<\/span><strong>'+label+'<\/strong><\/button>').join('')+'<\/nav>';
  }
  function contextTabs(){return '';}
  function toolTerms(value){
  const s=String(value||'').normalize('NFKC').toLowerCase().trim();
  const aliases=[['pin','pins','port','ports','接腳','腳位','引腳'],['instance','instances','實例'],['module','modules','模組'],['submodule','子模組'],['net','wire','線名'],['group','群組','分組'],['接線表','連線表'],['接線圖','連線圖'],['中斷連線','空接','nc'],['儲存','保存','存檔'],['匯入','導入','import'],['匯出','export'],['時脈','時鐘','clock','clk'],['重置','reset','rst_n']];
  const words=s.split(/\s+/);
  return words.map(w=>aliases.find(list=>list.includes(w))||[w]);
}
  const toolItems=[
    ['專案','設定','來源檔案、參數覆寫、Defines、具名組態、org 與操作紀錄','settings','settings sources profiles history'],
    ['專案','最近草稿','開啟先前的草稿','recent-drafts','recent projects'],
    ['專案','最近匯出與重試','查看下載紀錄','recent-download','recent downloads'],
    ['架構','選取','切換至選取工具 S','tool-select','select mode'],
    ['架構','方塊','在架構圖新增方塊 B','arch-add','新增方塊 add block'],
    ['架構','連線','切換至連線工具 A','tool-connect','connect draw wire'],
    ['架構','對外接腳','在圖框新增對外接腳','arch-top','top pin external'],
    ['架構','自動排列','依資料流重新排列方塊','reset-layout','arrange layout'],
    ['架構','搜尋','搜尋方塊、線名與接腳','search-view','search find ctrl f'],
    ['專案','模組清單','展開或收合本層的模組','rail-toggle','module list'],
    ['架構','快速接線','來源方塊、線名、目的方塊、位寬','quick-link','quick connect'],
    ['成果','更多格式','Visio、VBS、org、Empty、Linux、簡報、接腳','more-formats','export VBS slides PDF pictures Linux'],
    ...[['copy','複製圖片'],['png','PNG'],['svg','SVG'],['visio','Visio'],['vbs','Visio VBS'],['slide','簡報 16:9']].map(([key,name])=>['成果',name,'匯出圖面','picture-'+key,'export download copy image '+key]),
    ['介面圖','訊號對齊','打開左右兩側的靠上、置中、靠下選項','sheet-align','垂直排列 置中 居中 對齊 signal align alignment center format block 上對齊 下對齊'],
    ['介面圖','訊號表','用表格編輯方向、位寬與群組','sheet-table','欄位 接腳 訊號 名稱 width table pin'],
    ['介面圖','圖表並排','在同一頁看介面圖和訊號表','sheet-split','左右 分割 同時 split 並排'],
    ['介面圖','管理群組','編輯接腳群組與顏色','sheet-groups','分組 group 改名'],
    ['接線圖','排版與走線','開啟排列、手動走線與外觀設定','graph-layout','圖面設定 排列 移動 鎖定 解鎖 layout','layout'],
    ['接線圖','找訊號','搜尋 Top 接腳、實例或線名','graph-find','查找 尋找 搜尋 wire net signal ctrl f','graph'],
    ['專案','AI 接線助手','查看接線提案與本機 MCP 使用方式','ai-panel','AI agent mcp 設定'],
    ['專案','操作紀錄','檢視最近修改與復原範圍','history-open','undo redo 重做 回復 復原 歷史'],
    ['說明','試接一條線','接上 data, 查看產生的 Top RTL','first-wire','練習 教學 tutorial practice tx rx'],
    ['來源與模組','新增子模組','建立新模組的介面圖, 先編輯接腳與位寬','wb-add','新增模組 新建 建立子模組 submodule module block pin'],
    ['接線','接腳','顯示完整 Top 與所有方塊的接線','wb-graph','接線圖 graph top instance'],
    ['接線','只看兩端','選擇兩顆實例, 或選一顆實例和 Top 外框','pair-view','雙端 雙端接線 兩個模組 對接 兩端 pair focus instance'],
    ['接線','分組','依子系統和介面追蹤到個別訊號, 檢視 RTL 例化','system-view','系統與階層 架構圖 階層 批次分組 時脈域 hierarchy AXI APB APR clock'],
    ['接線','架構圖','拖曳模組、依群組檢視接線','group-view','架構總覽 架構圖 總覽圖 group architecture overview'],
    ['接線','接線檢查','查看錯誤、提醒與待接的接腳','tab:check','check error warning 驗證 驅動 衝突'],
    ['專案','建立新的 Top','從既有 RTL 或 Top 介面開始','ux-new','new 新建'],
    ['專案','開啟專案','恢復名稱、接線與導讀進度','load','json 載入 load'],
    ['專案','儲存專案','下載下次可以繼續編輯的 JSON','save','json 保存'],
    ['來源與模組','匯入 RTL','讀入 .v／.sv，更新或加入子模組','import-rtl','bottom up source'],
    ['來源與模組','定義暫代子模組','RTL 還沒完成，先列介面並放入 instances','flow-module-interface','top down stub placeholder'],
    ['來源與模組','增加多個相同模組','同一份 RTL，建立多個 instances','flow-instances','8 cemac core 重複 批次'],

    ['接線','Top 對外接腳','開啟 Top 介面, 編輯對外訊號','top-sheet','io port'],
    ['設計資料','Top 接腳設定','新增或修改 input／output／inout','tab:ports','io port'],
    ['接線','內部接線','命名並宣告模組之間的 wire','tab:nets','net 線名 中間 wire'],
    ['接線','訊號運算','反相、拼接、切片與 assign','tab:assigns','reset 反向 expression'],
    ['接線','同名建議','核對位寬及時脈域, 再決定哪些接腳一起連接','suggest','auto connect 自動 建議同名接線 同名 clock reset clk rst_n'],
    ['條件與參數','Defines 條件與位寬','編輯巨集、include 與 ASIC／FPGA 組態','tab:defines','define macro ifdef asic fpga'],
    ['條件與參數','Top 參數','設定 parameter／localparam','flow-parameters','parameter localparam'],

    ['專案','匯出','選擇 Top RTL、org、Empty 輸出或 Linux 工作包','tab:bundle','export'],
    ['成果','下載 Top RTL','目前單一組態的 Verilog','delivery-rtl','下載 download .v'],
    ['成果','下載 gen_top 輸入','取得目前組態的 org 和 Define 檔案','delivery-org','下載 .v.org gen_top 相容性'],
    ['成果','設定 Empty 輸出','修正輸出覆寫、預覽及下載 Empty 與 cfg','delivery-empty','output.cfg stub 暫代'],
    ['成果','Linux 工作包','雙模式 RTL、org、執行腳本與傳送步驟','bundle-open','下載 zip output cfg gen_empty bash csh SHA-256'],
    ['gen_top','匯入既有 org','帶入接線指令並核對子模組','import-org','load .org'],
    ['gen_top','進階 org 指令','保留原文與設定輸出格式','tab:advanced','format directive c_code'],
    ['介面圖','開啟介面圖','編輯 Top 對外接腳或返回目前的介面圖','diagram-open','vbs svg 摺疊 折疊 rtl diagram'],
            ['說明','開啟完整範本','已接好 Top I/O、兩模組、Empty cfg 與公司腳本','wb-practice-intro','tutorial guide 教學'],
    ['說明','README 操作說明','查閱操作方式與支援範圍','readme','文件'],
  ];
  // The action ID and its label are shared by the canvas, delivery panel and search.
  // scope selects where an action runs; subject commands ask which object first.
  const commands={
    'graph-add':['加入實例','將模組放入 Top','副本 新增 加入 instance','graph'],
    'graph-start-at-pin':['從這個接腳接線','在 Top 點選想開始接線的 pad','接腳 pad 修改綁定 改接','pin'],
    'pin-connect':['設定接腳綁定','從選取的 instance 接腳設定用途','pin 設定 常數 空接 浮接 綁定','pin'],
    'graph-group-ports':['查看組內接腳','在圖面點選 Group 或從追蹤 Group 選組別','分組 註解 group 成員','group'],
    'graph-connect-mode':['接線模式','在 Top 選起點和終點','連接 pin pad 導線','graph'],
    'graph-table':['表格','用表格檢查或批次設定接線','接線表 連線表 接腳與連線 綁定 bindings 批次 pin 常數 constant 空接 open 浮接 切片','table'],
    'graph-crossing-review':['圖面檢查','定位跳線、線距、pad 與 Block 問題','幾何 跨線 弧橋 跳線 線距 間距 重疊 座標 走線重疊 重疊走線 線條重疊 overlap','graph'],
    'graph-repair-jumps':['修復線距與擴大空間','在圖面檢查中定位並修復','橋 接線衝突 排線 繞線','review'],
    'graph-optimize':['重新自動走線','預覽新路徑, 套用後會取代手動轉折','重新最佳化走線 重排 重新排線 繞線 自動布線 autoroute auto route routing','layout'],
    'graph-arrange':['整理 Block 與 Top ports','重新排列 Block 和 Top ports 的位置','整理排列 排版 模組佈局','layout'],
    'graph-wire-edit':['調整走線','拖曳或用方向鍵微調轉折點','手動 線段 走線 轉角 折點','graph'],
    'graph-groups':['群組與顏色','開啟群組配色與追蹤面板','Group 顏色 配色','graph'],
    'graph-monochrome':['黑白','切換彩色或黑白圖面','單色 顯示','graph'],
    'graph-labels':['線名','切換 net 名稱顯示','訊號名稱 隱藏 標示','graph'],
    'graph-route':['切換直角／曲線','切換圖面路線形狀','智慧直角 線型 曲線','graph'],
    'graph-fullscreen':['全螢幕','切換 Top 接線圖全螢幕','全屏 畫布','graph'],
    'graph-visio-routed':['下載 Visio .vbs','匯出 Top 原生可編輯接線圖','下載 VBS Visio 跳線 接點 原生','graph'],
    'instance-delete':['從 Top 移除此顆','選擇要移除的 instance 並核對受影響的綁定','刪除 移除 submodule block 清除 實例','instance'],
    'instance-edit':['Instance 參數','選擇一顆 instance 調整名稱或參數','命名 參數 覆寫 parameter','instance'],
    'module-delete':['從專案移除模組','選擇模組定義並核對使用情況','刪除 移除 子模組 設計圖 介面圖 sub-module RTL 來源','module'],
    'bundle-show-files':['查看／複製工作檔','開啟工作包的檔案清單與個別預覽','預覽 複製 完整內容 org cfg sha-256 SHA256 單獨下載','bundle']
  };
  function commandLabel(action){return commands[action][0];}
  function commandButton(action,{label,id,pressed,title,className,disabled}={}){
    return '<button type="button" data-action="'+esc(action)+'"'+(id==null?'':' data-id="'+esc(id)+'"')+
      (pressed==null?'':' aria-pressed="'+Boolean(pressed)+'"')+(title?' title="'+esc(title)+'"':'')+
      (className?' class="'+esc(className)+'"':'')+(disabled?' disabled':'')+'>'+esc(label??commandLabel(action))+'</button>';
  }
  const quickDestinations=new Set([
    'sheet-align', 'sheet-table', 'sheet-split', 'sheet-groups', 'sheet-rtl',
    'rtl-preview-toggle', 'graph-layout', 'diagram-open', 'top-sheet', 'graph-find',
    'graph-table', 'group-view', 'wb-graph', 'ports-view', 'pair-view',
    'graph-optimize', 'history-open', 'ai-panel', 'h-up', 'h-uses',
    'h-report', 'search-view', 'rail-toggle', 'tool-select', 'tool-connect', 'quick-link', 'settings', 'more-formats'
  ]);
  function quickOpen(action){return quickDestinations.has(action);}
  function tools(options={}){
    const contextual=options.multi?[['接線','多埠並排','並排編輯同模組的多個實例','ports-view','多埠 連接 埠 port multi 並排']]:[];
    if(options.sheet)contextual.push(['介面圖','RTL 預覽','查看目前介面的 RTL 宣告','sheet-rtl','介面 verilog 預覽']);
    else contextual.push(['接線圖','RTL 預覽','查看目前 Top 的 RTL','rtl-preview-toggle','verilog 預覽','graph']);
    const extra=Object.entries(commands).map(([id,[label,desc,tags,scope]])=>[
      scope==='bundle'?'交付':scope==='module'?'模組定義':scope==='instance'?'Top Instance':'Top 接線圖',label,desc,id,tags,scope]);
    let catalog=toolItems.concat(contextual,extra);
    if(options.nested){
      // This scope edits a shared definition. Keep root-only project commands out.
      const local=new Set(['group-view','graph-table','ports-view','graph-layout','graph-optimize','graph-crossing-review','graph-add','wb-add','tab:nets','tab:assigns','history-open']);
      if(options.sheet)for(const key of ['sheet-align','sheet-table','sheet-split','sheet-groups','sheet-rtl'])local.add(key);
      catalog=catalog.filter(row=>local.has(row[3])).concat([
        ['本層','接腳','查看本層的方塊與接線','wb-graph','graph instance'],
        ['本層','邊界接腳','檢視本層的對外訊號','tab:ports','pin port io'],
        ['本層','返回上層','回到父層接線圖','h-up','父層 回上層 parent'],
        ['本層','共用位置','查看所有使用這個模組的實例路徑','h-uses','instance 共用 階層'],
        ['專案','檢查全案','查看全部子圖與根層的問題','h-report','檢查 error warning 接線檢查']
      ]);
    }
    const common=options.sheet?['sheet-align','sheet-table','sheet-split','sheet-groups','sheet-rtl']:
      ['wb-graph','group-view','graph-table','ports-view','top-sheet','graph-find','graph-optimize','import-rtl'];
    const priority=row=>common.includes(row[3])?common.indexOf(row[3]):common.length;
    return '<label class="work-search"><input id="fg-tool-search" type="search" placeholder="搜尋功能，例如 置中、走線、接腳、org" aria-label="搜尋功能" autocomplete="off"></label><div class="fg-tool-list">'+
      catalog.sort((a,b)=>priority(a)-priority(b)).map(([group,title,desc,action,tags,scope],i)=>'<button class="fg-tool-row" '+
        (action.startsWith('tab:')?'data-tool-tab="'+esc(action.slice(4)):'data-tool-action="'+esc(action))+'"'+
        (scope?' data-tool-scope="'+scope+'"':'')+' data-tool-order="'+i+'" data-tool-search="'+esc([group,title,desc,tags].join(' ').normalize('NFKC').toLowerCase())+'"><span>'+esc(group)+'</span><strong>'+esc(title)+'</strong><small>'+esc(desc)+'</small><b aria-hidden="true">→</b></button>').join('')+
      '</div><p id="fg-tool-empty" hidden>沒有符合的功能。試試「接線」、「模組」或「下載」。</p>';
  }
  return {esc,titles,stage,home,navigation,contextTabs,heading,help,deliveryChoices,commandLabel,commandButton,tools,toolTerms,quickOpen};
});
