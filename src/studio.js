/* Workspace-only commands. Never translate or persist model values. */
(function(){
'use strict';
const d=document, $=(s,r=d)=>r.querySelector(s), all=(s,r=d)=>Array.from(r.querySelectorAll(s));
let en=false;
try{en=localStorage.getItem('wiu.workspace.lang')==='en'}catch{}
const messages={
'新線名或運算式':'Wire / expr','來源模組　訊號　目的模組　位寬 (預設 1 bit)':'Source   Signal   Destination   Width (default 1 bit)','用空格分隔欄位. 會新增兩個子模組介面、兩顆方塊和一條實際接線. 可一次復原.':'Separate fields with spaces. This creates two interfaces, two instances and a real net. Undo restores everything in one step.',
'圖':'Map','表':'Table','方塊 / 分組 / 接腳':'Block / Grouping / Pin','開新圖':'New drawing','最近草稿':'Recent drafts','進階':'Advanced','模組':'Modules','表格檢視':'Table view','系統分組':'System','接腳級接線圖':'Pin wiring','改字':'Rename','刪除':'Delete','方塊':'Block','接腳':'Pin','＋方塊':'+ Block','＋對外接腳':'+ I/O','搜尋方塊、分組、接腳或線名':'Find block, grouping, pin or wire','快速建立連線':'Quick connection','＋ 快速接線':'+ Link','建立第一條連線':'Create your first connection','快速建立兩個模組, 或匯入已接好的 Top.':'Create a module pair or import a wired Top.','建立並接線':'Create & connect','目前圖面 · 架構圖':'Current architecture','目前圖面 · 系統與階層':'Current system view','下載 PNG':'Download PNG','下載 SVG':'Download SVG','目前圖面 Visio · VBS':'Current drawing · VBS','簡報 16:9':'Slides 16:9','Top 接線圖':'Top wiring','接線圖 VBS':'Wiring VBS','其他接線圖選項':'Wiring options','工程檔案':'Project files','分組全圖':'Group overview','複製圖片':'Copy image','其他圖層':'Layers',
'點 Top 分組或連線查訊號 · 拖曳方塊排列':'Select a Top group or link for signals · Drag to arrange',
'在架構圖定位':'Locate in diagram','返回原圖':'Back to diagram','分組階層':'Groups','本層分組與階層':'Groups & hierarchy','Top 介面':'Top interfaces',
'本層系統圖':'System view','介面與位寬':'Interfaces','系統全圖':'System overview','相鄰互連':'Neighbors','進入內部':'Enter block','主要路徑':'Main paths','控制與狀態':'Control / Status','圖面層次':'Detail level','聚焦方塊':'Focus instance','點線查訊號 · 拖曳方塊排列':'Inspect a link · Drag to arrange','一般':'Normal','直立':'Vertical','水平':'Horizontal','返回全部方塊':'All instances','介面架構':'Interfaces','方塊總覽':'Instances','逐組介面':'All groups','返回全圖':'Back to overview','全部方塊':'All instances','收合分組':'Collapse groups','點分組查看成員 · 點線查訊號':'Select a group for members or a link for signals','點線查訊號 · 拖曳方塊排列':'Select a link to inspect signals · Drag blocks to arrange',
'開始設計':'Start a design','可先建立介面或匯入 RTL':'Create a module or import RTL','點連線查看介面，點方塊切換中心。圖層可單選及加選，箭頭數字為端點路徑數。':'Select a link to inspect it or a block to center it. Arrows count endpoint paths.','點連線查訊號，點右側方塊繼續追線。實線送出，虛線接收。':'Select a link to inspect signals or an instance to continue. Solid lines send, dashed lines receive.','選擇一組介面，展開通道與實際訊號。':'Choose an interface to see channels and signals.','依接腳與名稱推測介面。箭頭以所選方塊為基準，→ 送出、← 接收。':'Inferred from pin names. Relative to the selected instance, → sends and ← receives.','分組內部連線數':'Internal connections','拖曳方塊移動, 拉右下角調大小 · 數字為線數 · 點連線或 Top 查訊號':'Drag a block to move or its corner to resize. Counts refer to nets. Select a link or Top to inspect signals.','編輯':'Edit','追蹤':'Trace','尋找與取代　Ctrl+H':'Find and replace   Ctrl+H','剪下':'Cut','複製':'Copy','貼上':'Paste','刪除':'Delete','建立副本':'Duplicate','分組接腳配對':'Match grouped pins','專注編輯':'Focus','名稱與參數覆寫':'Names & parameters','預覽與複製':'Preview & copy','下載 Top RTL':'Download Top RTL','欄位待套用':'Pending edit','名稱需以英文字母或底線開頭，後接英數字、底線或 $。不可使用 Verilog 保留字。':'Start with a letter or underscore. Use letters, digits, underscores or $. Avoid reserved words.','＋ 新增子模組':'+ Module','已取消輸入':'Canceled','已套用':'Applied','儲存可續編專案 .wiu.json':'Save project .wiu.json','複製這列':'Copy row','畫模組介面、接好訊號，再匯出 RTL 和圖面。':'Define interfaces, connect signals and export RTL or diagrams.',
'新建專案':'New project','匯入 RTL':'Import RTL','開啟專案或圖檔':'Open project or drawing','從範例開始':'Examples',
'試接一條線':'Wire two pins','練習連接兩端的 data 接腳，保留原本的草稿。':'Connect the data pins in a separate practice project.',
'更多範例':'More examples','開啟完整範本':'Full example','探索 Atlas SoC':'Explore Atlas SoC','5 個子系統 · 128 顆方塊 · 追蹤 AXI 與位元切片':'5 subsystems · 128 instances · AXI and bit slices',
'專案':'Project','找功能':'Find tools','接線檢查':'Review','儲存':'Save','匯出':'Export','另存專案':'Save as','退出練習':'Exit example',
'方塊互連':'Instances','功能分組':'Groups','簡報':'Slides','點列選取 · Ctrl 加選 · Shift 連選 · 點線名欄或選一列按 F2 編輯':'Select a row · Ctrl to add · Shift for range · Click a wire field or select one row and press F2',
'點標題選列或欄 · 拖曳或 Shift 選範圍 · Ctrl+C / V 複製貼上 · 雙擊接線格或按 F2 編輯 · Enter 往右 · Tab 往下':'Headings select rows or columns · Drag or Shift to select a range · Ctrl+C / V to copy or paste · Double-click a wire cell or press F2 · Enter moves right · Tab moves down','兩端接線圖':'Wire pair','兩端接線表':'Pair table','展開所選介面':'Expand interface','點線查兩端接腳 · 點方塊看相鄰方塊':'Select a line for pins or a block for neighbors','簡報預覽':'Slide preview','搜尋方塊、接腳或線':'Filter by pin or net','查無資料':'No results','上一頁':'Previous','下一頁':'Next','複製圖片':'Copy image','只看圖':'Image only','回主圖':'Diagram','返回全部方塊':'All instances','完整圖':'Fit','展開全部介面':'Show interfaces','回到總覽':'Overview','分組介面':'Interfaces','分組篩選':'Groups','分組階層':'Groups','系統互連':'System','中心分組':'Center','查看成員':'Members','中心分組的直接連線':'Direct group links','分組與成員':'Group membership','例化關係':'Instantiation','單一方塊的介面':'Instance interfaces','架構圖':'Overview','接線圖':'Wiring','接線表':'Table','Top 對外接腳':'Top ports','多埠並排':'Multiport','邊界接腳':'Boundary','系統與階層':'System',
'子模組定義':'Modules','新增子模組':'New module','全部':'All','已使用':'Used','未使用':'Unused','設計資料':'Design data','尚未加入 Top':'Unused',
'來源檔案':'Sources','方塊與參數覆寫':'Instances & parameters','Top 接腳設定':'Top pins','內部接線':'Nets','Defines 組態':'Defines','進階 org':'Advanced org',
'只看兩端':'Pair view','顯示全部':'Show all','＋ 加入方塊':'+ Instance','找訊號':'Find signal','連續接線':'Wire mode','自動走線':'Auto-route',
'排版與走線':'Layout','RTL 預覽':'RTL preview','更多':'More','完整圖':'Fit','縮放':'Zoom','開啟專案或圖檔　Ctrl+O':'Open project   Ctrl+O',
'建立新專案':'New project','修改 Top 名稱':'Rename Top','最近匯出與重試':'Recent exports','操作紀錄':'History','AI 接線助手 · MCP':'AI wiring · MCP',
'組態與檔案':'Config & files','具名組態':'Profiles','學習與說明':'Help & examples','完整範本':'Full example','另存為我的專案':'Save a copy','使用說明':'User guide',
'接線欄 →':'Nets →','← 接腳欄':'← Pins','系統':'System','系統圖':'System','階層圖':'Hierarchy','介面追線':'Trace','RTL 結構':'RTL tree','說明':'Help','明細':'Details','中心':'Center','進入階層':'Open hierarchy','控制':'Control','中斷':'IRQ',
'方塊設定':'Block','判讀範圍':'Scope','所選連線':'Selected link','展開全部介面':'Expand interfaces','回到總覽':'Overview','自動排列':'Arrange','符合畫面':'Fit','顯示的分組':'Groups','顯示的分組':'Groups',
'全部方塊':'All instances','只看未接':'Unbound','同名建議':'Match names','貼上接線表':'Paste table','更多接線工具':'More','勾選接腳可批次處理':'Select pins for batch actions',
'方向':'Dir','位寬':'Width','連到方塊 / 分組 / 接腳':'To Block / grouping / pin','線名／運算式':'Wire / expression','狀態':'Status','操作':'Action',
'設定':'Edit','已設定':'Bound','未設定':'Unset','接線':'Wire','常數':'Const','空接 NC':'NC','刻意不接 NC':'Explicit NC','接到線／新建線':'Connect net','分配切片':'Slice','升為 Top 接腳':'Expose to Top','取消選取':'Deselect','清除設定':'Clear',
'介面圖':'Interface','訊號表':'Signals','並排':'Split','＋ 左側接腳':'+ Left','＋ 右側接腳':'+ Right','＋ 間隔':'+ Space','＋ 分組':'+ Group','訊號對齊':'Align pins','接腳屬性':'Inspector','尋找':'Find',
'介面 VBS':'Pins VBS','複製兩端':'Copy path','定位接線表':'Find in table','兩端接線圖':'Pair view','跨層追線':'Trace hierarchy','回階層圖':'Hierarchy','其他分組間連線':'Other connections',
'搜尋模組 / 方塊':'Find module or instance','搜尋方塊、分組、接腳或線名':'Find instance, group, pin or net','搜尋方塊、介面或線':'Find instance, port or net','選擇方塊':'Select instance','模組列表':'Modules',
'雙擊方塊標題改名 · 右鍵進入內部 · 點接腳接線 · 點線追蹤':'Double-click a title to rename · Right-click to enter · Click a pin to wire or a wire to trace',
'清空接線會回到未設定。明確選擇「空接 NC」才會產生 .pin()。Top 對外接腳請從 Top 介面編輯。':'Clear to unset. Only explicit NC generates .pin(). Edit Top pins in Top ports.',
'復原':'Undo','重做':'Redo','說明與練習':'Help & examples','匯出 RTL、org、Empty 或 Linux 工作包':'Export RTL, org, Empty or a Linux bundle','逐一接線':'One pin at a time','分組配對':'Match groups','取消':'Cancel','套用':'Apply','關閉':'Close','回設計':'Back','儲存專案':'Save project','多選：關':'Multi-select off','多選：開':'Multi-select on','定位選取':'Locate selection'
};
Object.assign(messages,{
 '＋方塊':'+ Block','＋對外接腳':'+ Top pin','匯入 RTL':'Import RTL','連線':'Connect','選取':'Select','改字':'Rename','複製方塊':'Duplicate','快速接線':'Quick link','補上接腳':'Connect pins','唯讀 · 部分還原':'Read-only · Partial',
 '從左下角加兩個方塊':'Add two blocks at the bottom left','按':'Press','連線, 依序點來源和目的方塊, 輸入線名與位寬.':'to connect. Click source, then destination. Type a name and width.',
 '已有設計? 點「匯入 RTL」直接畫出架構圖.':'Already have a design? Use Import RTL to draw it.',
 '拖曳方塊排列, 點線看接腳':'Drag blocks to arrange. Click a link for pins.',
 '點來源方塊, 再點目的方塊':'Click source, then destination.',
 '點方塊或線改名, Enter 確認':'Click a block or link to rename. Enter to confirm.',
 '唯讀圖仍可拖曳、儲存或複製圖片':'Drag to arrange, save the project or copy the image.',
 '輸入線名和位寬, 例如 AXI 256b. Enter 確認, Esc 取消':'Type name and width, e.g. AXI 256b. Enter confirms, Esc cancels.',
 '可先匯出圖片. 要產生 RTL, 請確認兩端接腳. 匯入的模組只沿用既有接腳.':'Image export is available. Confirm both pins for RTL. Imported modules use existing pins only.'
});
Object.assign(messages,{
 '修改圖名':'Rename drawing','未命名':'Untitled','方塊':'Block','只看草圖':'Sketches only','草圖':'Sketch','草圖線':'Sketch wire',
 '接腳名稱':'Pin name','待接':'Pending','＋接腳':'+ Pin','完整介面':'Full interface','雙向':'In/out','輸入':'Input','輸出':'Output','位寬未填':'Width not set','未知':'Unknown','位寬未知':'Unknown width',
 'RTL 方塊名稱':'RTL block name','預定 RTL 線名':'Planned RTL wire name','RTL 線名':'RTL wire name','開啟專案或圖檔　Ctrl+O':'Open project or diagram　Ctrl+O','最近匯出與重試':'Recent downloads','方塊與參數覆寫':'Blocks and parameters','操作紀錄':'History','進階':'Advanced','找功能　Ctrl+K':'Find tools　Ctrl+K','AI 接線助手 · MCP':'AI wiring · MCP','設計起點與範例':'Start and examples',
 'org 設定':'org settings','Defines　未啟用':'Defines　Off','具名組態':'Profiles','完整範本':'Example project','說明與練習':'Help and exercises','開新圖':'New drawing','最近草稿':'Recent drafts','設計資料':'Design data','來源檔案':'Source files',
 '匯出':'Export','複製圖片':'Copy image','簡報 16:9':'Slides 16:9','接腳級接線圖':'Pin wiring','接線圖 VBS':'Wiring VBS','其他接線圖選項':'More wiring options',
 '逐一接線':'Individual pins','多埠並排':'Side by side','內部接線':'Internal wires','訊號運算':'Expressions','對外接腳':'External pins','全部方塊':'All blocks','只看兩端':'Two endpoints','同名建議':'Match by name','貼上接線表':'Paste wiring','更多接線工具':'More tools',
 '連到方塊 / 分組 / 接腳':'To block / grouping / pin','切換表格':'Switch table','選擇接腳':'Choose pins','復原':'Undo','重做':'Redo','關閉':'Close','套用':'Apply','儲存專案':'Save project','已還原上次的圖':'Last drawing restored',
 "點左下角「＋方塊」開始畫圖":"Click + Block at the bottom left to start","加入兩個方塊後，按 A，依序點來源和目的，再輸入線名與位寬。":"Add two blocks, press A, click the source and destination, then type the wire name and width.","已有設計？點「匯入 RTL」直接畫出架構圖。":"Already have a design? Choose Import RTL to draw it.","匯入 RTL 與設計材料":"Import RTL and design files","＋ 選擇檔案":"+ Choose files","或將多份 .v / .sv / .org / .vh 拖到這裡":"or drop .v / .sv / .org / .vh files here","加入 Top 和子模組 RTL，預覽時可還原既有接線或只畫圖（唯讀）。":"Include top and child modules to restore wiring or open a read-only drawing.","RTL (Top / 子模組)":"RTL (Top / submodule)","移除":"Remove","進階設定 · 檔案用途、路徑、Defines 與 include":"Advanced · File roles, paths, defines and includes","貼上原文":"Paste source","下一步可選擇只匯入模組定義, 或放入 Top 並開始接線. 確認前不會改動專案.":"Next, import definitions or place blocks. No changes until you confirm.","清空本次材料":"Clear selection","預覽匯入":"Preview import","匯入方式":"Import mode","匯入子模組，手動組裝":"Import modules for manual wiring","還原具名、位置式接腳與 assign，保留完整原文。":"Restore named pins, positional pins and assignments. Keep the original source.","整筆匯入可以一次復原 (Ctrl+Z). 既有方塊不會重複加入, 除非手動指定新增顆數.":"Undo the import with Ctrl+Z. Existing blocks are kept unless you request more copies.","← 返回修改":"← Back","還原 Top 並開啟架構圖":"Restore top and open drawing","開啟獨立唯讀工程, 可復原、調整排版及另存. 無法匯出 RTL.":"Open a separate read-only drawing. You can undo, adjust and save it. RTL export is disabled.","開啟唯讀圖面":"Open read-only drawing","草圖線尚未接好, 無法匯出 RTL":"Complete sketch wires before exporting RTL","下列線還缺實際接腳或接線. 在架構圖點線, 選「補上接腳」. 你仍可複製圖片或匯出 PNG、SVG.":"Click a wire and choose Add pins. You can still copy or export an image.",
 "多埠並排 (需同模組副本)":"Side by side (requires copies)",
 "草稿尚未暫存 · 尚未下載專案":"No local draft · Project not yet downloaded",
 "Visio · 圖片版 (全部階層)":"Visio · Pictures (all levels)","Visio · 圖片版":"Visio · Picture","Visio · 全部階層 (.vsdx)":"Visio · All levels (.vsdx)","接線圖 VBS · 全部階層":"Wiring VBS · All levels","RTL · 全部階層":"RTL · All levels"
});
function translate(s){
 if(/^已(復原|重做)：/.test(s))return s.replace(/^已復原：/,'Undid ').replace(/^已重做：/,'Redid ').replace(/。$/,'.');
 if(/[\u4e00-\u9fff]/.test(s)){
  const msg=s.replace(/^本次待匯入 (\d+) 份$/,'$1 files selected').replace(/^專案已有 (\d+) 份 RTL · (\d+) 份 include · (\d+) 個啟用的 define$/,'Project · $1 RTL files · $2 includes · $3 enabled defines').replace(/^預覽匯入 (\d+) 份$/,'Preview import ($1)').replace(/^(\d+) 份材料 · (\d+) 個讀入模組$/,'$1 files · $2 modules').replace(/^目前 Top 有 (\d+) 顆方塊$/,'Top contains $1 blocks').replace(/^還原既有 Top 接線 · /,'Restore top wiring · ').replace(/^只畫圖（唯讀） · /,'Draw only (read-only) · ').replace(/^部分還原 · /,'Partial · ').replace(/(\d+) 顆方塊 · (\d+) 筆接腳接線 · (\d+) 筆 assign$/,'$1 blocks · $2 pins · $3 assignments').replace(/(\d+) 顆方塊 · (\d+) 筆接腳連接 · (\d+) 處需核對$/,'$1 blocks · $2 pins · $3 items to check').replace(/^材料與來源變更 \(/,'Source changes (').replace(/^已還原 (.+) · (\d+) 個方塊 · (\d+) 筆接線$/,'Restored $1 · $2 blocks · $3 connections');
  if(msg!==s)return msg;
 }
 const dynamic=s.replace(/^接腳 (\d+)$/,'Pins $1').replace(/^修改後會同步更新 (\d+) 個 (.+) 方塊。$/,'Changes apply to all $1 copies of $2.').replace(/^(\d+) 條草圖待接$/,'$1 pending wires').replace(/^(\d+) 錯誤 · (\d+) 待接 · (\d+) 提醒$/,'$1 errors · $2 pending · $3 notices').replace(/^草稿已暫存.*$/,'Draft saved locally').replace(/^草稿暫存中.*$/,'Saving locally…');
 if(dynamic!==s)return dynamic;
 return Object.hasOwn(messages,s)?messages[s]:s.replace(/^聚焦方塊 · 全部 \((\d+)\)$/,'Focus · All ($1)').replace(/^目前圖層未顯示 (\d+) 顆方塊 · 可切換全部$/,'$1 blocks hidden · Select All to reveal').replace(/^(\d+\/\d+) 組介面$/,'$1 interfaces').replace(/^方塊 · (\d+)$/,'Blocks · $1').replace(/^顯示 (\d+) \/ (\d+) 筆$/,'$1 / $2 rows').replace(/^已選 (\d+) 筆$/,'$1 selected').replace(/^(\d+) 組 · ([\d,]+) 筆端點路徑$/,'$1 groups · $2 paths').replace(/^(\d+) 錯誤 · (\d+) 待接 · (\d+) 提醒$/,'$1 errors · $2 open · $3 alerts').replace(/^(\d+) 組連線$/,'$1 links');
}
// Abbreviate only the narrow view switch. Retain the full accessible name.
const shortNames={'架構圖':['架構','Map'],'接線圖':['接線','Wire'],'接線表':['表格','Table'],'Top 對外接腳':['Top','Top'],'多埠並排':['多埠','Ports'],'系統':['系統','SoC'],'邊界接腳':['邊界','I/O']};
function smallTabs(){
 for(const b of all('.wiu-segment button')){
   const name=b.dataset.fullLabel||Object.keys(shortNames).find(s=>[s,messages[s]].includes(b.textContent));
   if(!name)continue;
   b.dataset.fullLabel=name;
   const label=en?messages[name]:name;
   b.setAttribute('aria-label',label);
   const t=matchMedia('(max-width:510px)').matches?shortNames[name][+en]:label;
   if(b.textContent!==t)b.textContent=t;
 }
}
matchMedia('(max-width:510px)').addEventListener('change',smallTabs);
const originals=new WeakMap();
window.WIUTranslate170=translate;
const ui='.a-dialog,.a-dialog-content,.a-dialog-body,.pins169,.rtl169,.partial-rail,.a-dialog-head,.a-dialog-foot,.wiu-issue-list,.r146-table-tools,.r119-connections>.a-empty,.draft-list169,.modules169>summary,.table-mode169,.arch-foot168,.start168,.read-label,.draft168,.slides-dock,.arch-scope,.wiu-main,.wiu-design-nav,.wiu-module-actions,.wiu-section,.r119-side-filter,.wb-instance-list>summary,.r69-design-settings,.wiu-start,.module-tools,.sy-head,.sy-tools,.sy-chan,.sy-actions,.sy-info>.sy-kicker,.sy-info>.sy-sub,.sy-info>p,.sy-hint,.sy-subhead,.r141-selection>span,.r134-save-alert,[data-r118-edit-status],.studio-copyrow,[data-action=delivery-normal-download],[data-action=delivery-normal-preview],.studio-copy,.r146-context,.r146-table-tools,.r141-toolbar,.wiu-graph-tools,.wiu-top-tabs,.r132-review-table thead,.r118-binding-mode,[data-row-status],[data-action=pin-connect],.studio-readout,.wiu-status,.desk-status,dialog button,.quick-link label,.quick-link p,.new-architecture,.layer-menu,.wiu-output-menu';
const skip='svg,textarea,code,pre,.wiu-top-label b,.sy-results,.studio-lang,[data-value],[contenteditable=true]';
function localize(root){
 const apply=n=>{
   if(n.nodeType===3){
     const v=n.data,k=v.trim(),old=originals.get(n);
     if(!k)return;
     if(en){const t=translate(k);if(t!==k){originals.set(n,[v,t]);n.data=v.replace(k,t)}}
     else if(old&&k===old[1])n.data=old[0];
     return;
   }
   if(n.nodeType!==1||n.matches(skip))return;
   if(n.tagName==='OPTION'&&!n.hasAttribute('value'))return;
   for(const a of ['placeholder','aria-label','title']){
     if(!n.hasAttribute(a))continue;
     const v=n.getAttribute(a),t=translate(v);
     if(en&&v!==t){let o=originals.get(n)||{};o[a]=[v,t];originals.set(n,o);n.setAttribute(a,t)}
     else if(!en){const o=originals.get(n)?.[a];if(o&&v===o[1])n.setAttribute(a,o[0])}
   }
   for(const child of n.childNodes)apply(child);
 };
 if(root.nodeType===1&&root.closest(skip))return;
 if(root.nodeType===1&&root.closest(ui))apply(root);
 else if(root.nodeType===3){if(root.parentElement?.closest(ui)&&!root.parentElement.closest(skip))apply(root)}
 else for(const x of all(ui,root))if(!x.closest(skip))apply(x);
}
/* Keep the original command node, including its listeners and disabled state.
   Only refit on a change in available width or language, never while typing. */
const bars='.wiu-graph-tools,.r146-table-tools:has(#a-filter),.r141-toolbar:not(.work168 .r141-toolbar)',groups=new Map();
function fit(bar){
 const g=groups.get(bar);if(!g||!bar.isConnected||!bar.clientWidth)return;
 const {items,menu,extra}=g;if(menu.open)return;
 for(const [node,mark] of items)if(node.hasAttribute('data-stowed')){mark.after(node);node.removeAttribute('data-stowed')}
 if(extra)menu.hidden=true;
 const need=()=>{
   if(bar.scrollWidth>bar.clientWidth+1)return true;
   // End-aligned flex children can overflow to the left without increasing scrollWidth.
   const bounds=bar.getBoundingClientRect();
   const children=[...bar.children].filter(el=>el.offsetWidth);
   if(children.some(el=>{const r=el.getBoundingClientRect();return r.left<bounds.left-1||r.right>bounds.right+1}))return true;
   if(extra&&bar.clientWidth<600)return bar.clientHeight>92||!!bar.querySelector(':scope>select[data-flow-mode]');
   const a=all(':scope>button,:scope>input,:scope>select,:scope>details,:scope>output,:scope>label',bar).filter(e=>e.offsetWidth);
   return a.length&&Math.max(...a.map(e=>e.offsetTop+e.offsetHeight/2))-Math.min(...a.map(e=>e.offsetTop+e.offsetHeight/2))>16;
 };
 for(const [node] of items){
   if(!need())break;
   if(!node.offsetWidth||node.contains(d.activeElement))continue;
   menu.hidden=false;node.dataset.stowed='';$(':scope>div',menu).prepend(node);
 }
}
const resizer=new ResizeObserver(entries=>{for(const entry of entries){
 const g=groups.get(entry.target);if(!g||g.width===entry.contentRect.width)continue;g.width=entry.contentRect.width;fit(entry.target)
}});
function watchBars(){
 smallTabs();
 for(const [bar] of groups)if(!bar.isConnected){groups.delete(bar);resizer.unobserve(bar)}
 for(const bar of all(bars)){
   if(groups.has(bar))continue;
   const extra=bar.matches('.r141-toolbar');let menu;
   if(extra){menu=d.createElement('details');menu.className='r69-menu studio-overflow';menu.innerHTML='<summary>更多</summary><div></div>';menu.hidden=true;bar.append(menu)}
   else menu=all(':scope>details.r69-menu',bar).at(-1);
   if(!menu)continue;
   const candidates=extra?['[data-action=system-view]','[data-action=quick-link]','[data-arch-action=reset-layout]','[data-arch-action=toggle-map]','[data-arch-action=wire-labels]','[data-arch-action=fit]','[data-flow-mode]','[data-arch-action=expand-flow]','[data-arch-pick]','.flow-layers']:
   bar.matches('.wiu-graph-tools')?['[data-action=workspace-present]','[data-action=rtl-preview-toggle]','[data-action=graph-optimize]','[data-action=graph-connect-mode]','[data-action=graph-add]']:
   ['[data-action=paste-connections]','[data-action=suggest]','label:has(#a-unbound)'];
   const items=candidates.map(s=>$(':scope>'+s,bar)).filter(Boolean).map(node=>{const mark=d.createComment('command');node.before(mark);return [node,mark]});
   groups.set(bar,{menu,extra,items});resizer.observe(bar);
 }
}
function lang(){
 d.documentElement.lang=en?'en':'zh-Hant';
 for(const b of all('.studio-lang')){const t=en?'ZH':'EN';if(b.textContent!==t)b.textContent=t}
}
function selection(target){
 const row=target.closest?.('.r132-review-table tr[data-row-key],.r132-review-table tr[data-top-key]'),out=$('.studio-readout');
 if(!row||!out)return;
 const paths=all('.r132-endpoint',row).map(n=>$('.r132-instance',n).textContent+'.'+$('strong',n).textContent);
 const field=$('input[data-connection]',row);
 const v=[paths[0],row.cells[2].innerText,row.cells[3].innerText,field?.value,...paths.slice(1)].filter(Boolean).join('   ·   ');
 if(!v)return;out.dataset.value='';out.textContent=v;out.scrollLeft=0;out.title=v;const copy=$('.studio-copyrow');if(copy){copy.hidden=false;copy.dataset.route=v}
}
function syncJump(box){
 const btn=$('.studio-jump');if(!btn||!box)return;
 const atEnd=box.scrollLeft>0&&box.scrollLeft>=box.scrollWidth-box.clientWidth-10;
 const label=atEnd?(en?'← Pins':'← 接腳欄'):(en?'Nets →':'接線欄 →');
 if(btn.textContent!==label)btn.textContent=label;
}
window.addEventListener('resize',()=>syncJump($('.r146-table-box')));
d.addEventListener('scroll',e=>{
 if(e.target.matches?.('.r146-table-box'))syncJump(e.target);
},true);
d.addEventListener('focusout',e=>{if(e.target.matches?.('input[data-connection]'))selection(e.target)});
d.addEventListener('focusin',e=>selection(e.target));
d.addEventListener('input',e=>{if(e.target.matches('[data-connection]'))selection(e.target)});
d.addEventListener('click',async e=>{
 const b=e.target.closest?.('.studio-lang,.studio-detail,.studio-copy,.studio-copyrow,.studio-jump');
 if(!b){selection(e.target);return}
 e.preventDefault();e.stopPropagation();
 if(b.matches('.studio-jump')){
   const box=$('.r146-table-box');if(!box)return;
   const right=box.scrollLeft<box.scrollWidth-box.clientWidth-10;
   box.scrollLeft=right?box.scrollWidth:0;
   b.textContent=right?(en?'← Pins':'← 接腳欄'):(en?'Nets →':'接線欄 →');return;
 }
 if(b.matches('.studio-lang')){
   en=!en;try{localStorage.setItem('wiu.workspace.lang',en?'en':'zh')}catch{}
   lang();window.dispatchEvent(new Event('wiu-language'));localize(d);smallTabs();for(const [bar] of groups)fit(bar);return
 }
 if(b.matches('.studio-detail')){
   const s=b.closest('.wiu-system'),on=s.classList.toggle('show-detail');b.setAttribute('aria-expanded',String(on));return
 }
 const label=b.classList.contains('studio-copyrow')?(en?'Copy row':'複製這列'):(en?'Copy path':'複製兩端');
 try{await navigator.clipboard.writeText(b.dataset.route);b.textContent=en?'Copied':'已複製'}
 catch{const area=d.createElement('textarea');area.readOnly=true;area.value=b.dataset.route;area.rows=3;area.style.width='100%';b.after(area);area.select();b.textContent=en?'Ctrl+C':'按 Ctrl+C';area.onblur=()=>area.remove()}
 setTimeout(()=>b.textContent=label,1600)
},true);
let pending=false;
const observer=new MutationObserver(changes=>{
 let structure=false;
 for(const change of changes){
  if(change.target.matches?.('.r119-connections')&&Array.from(change.addedNodes).some(n=>n.matches?.('.r146-context')))syncJump($('.r146-table-box'));
  if(!en&&change.target.closest?.('tbody,.wb-rail,.sy-side,.sy-stage,.wiu-graph-tools,.r146-table-tools,.r141-toolbar,.studio-readout'))continue;
  if(change.target.closest?.('svg,.wb-canvas,.sy-paper,pre,code,textarea'))continue;
  for(const node of change.addedNodes){
    if(node.nodeType===1){
     if(node.matches('.wiu-main,.studio-lang')||change.target.matches?.('.a-switch'))lang();
     if(node.matches(bars)||node.matches('.wiu-top-tabs,.r141-architecture,.r119-connections,.a-panel,.a-main,.a-shell')||change.target.matches?.('.a-panel,.a-main,.a-shell'))structure=true;
     if(en)localize(node)
    }else if(node.nodeType===3&&en)localize(node);
  }
 }
 if(structure&&!pending){pending=true;queueMicrotask(()=>{pending=false;watchBars()})}
});
lang();if(en)localize(d);watchBars();observer.observe(d.body,{childList:true,subtree:true});
})();
