# WrapItfUp r176.2

修正從三個練習或兩方塊完整範本切換到個人圖面後, 重新整理會遺失修改的問題. 開啟工程、匯入個人 RTL、開新圖及還原草稿與範例共用退出流程. 練習用的 RTL、步驟提示與退出行為保留. [操作驗證](docs/VERIFICATION-r176.2.md).

Fixed autosave when leaving a practice drawing for a personal project. The built-in RTL exercise remains isolated. The workbook format and RTL generator are unchanged.

# WrapItfUp r176.1 · 離線預覽

範例與個人草稿分開處理. 新 SoC 範例含 7 個方塊, 可另存自己的副本. 搜尋寬方塊會顯示名稱. 從方塊邊緣圓點拖到目的方塊可建立草圖線, A 鍵仍可使用. [操作與測試結果](docs/VERIFICATION-r176.1.md).

# WrapItfUp r176 · B 預覽

以 A 為基準. 單擊保留畫面, 按「詳細」或 Enter 才顯示右欄. 搜尋定位、雙擊新增復原及無空格位寬已調整. 四檢視固定於頂列, 畫圖工具在左側, 物件操作在選取旁. 首次畫面提供匯入、空白與獨立範例. 不含下一步拖線, 未發布.

[操作與測試結果](docs/VERIFICATION-r176.md) · [瀏覽器測試逐項變更](docs/B-TEST-CHANGES.md) · [Node 測試逐項變更](docs/B-NODE-TEST-CHANGES.md)

# WrapItfUp r176 · A 預覽

以 r175.6 為基準, 僅調整輸入與定位、面板及匯出入口. 這是供檢查的離線預覽, 尚未更換工具列或新增圓點連線, 也未發布到正式網站.

- 支援不帶 b 的數字位寬和即時預覽. 右側純名稱欄保留原字面值.
- 方塊與線的詳細資料在右側分欄. 接線檢查先顯示清單, 點項目再定位.
- 表格可匯出架構圖. Ctrl+F 搜尋, 雙擊畫布空白處新增並命名方塊.
- 應用程式顯示 r176, 套件與 MCP 版本為 0.176.0. 存檔沿用 175.6 寫入版號, 維持相同時間與內容的 .wiu.json 位元組一致.

[驗證記錄](docs/VERIFICATION-r176-A.md) · [操作方式](docs/WORKSPACE.md)

# WrapItfUp r175.6

[網站 / Live app](https://xinyu0416.github.io/WrapItfUp/) · [離線版 / Offline](README.md#offline) · [驗證 / Verification](docs/VERIFICATION-r175.6.md)

- 網站和單檔版為 r175.6, MCP 與 npm 套件版號為 0.175.6. 離線檔名為 `WrapItfUp-r175.6-offline.html`.
- 沿用 r175.6 的編輯和匯出方式. 與 r173 相比, 對外線可分側設定名稱和箭頭, 主要路徑優先降低交叉. 接線表可連續輸入並檢查運算式, 方塊清單可在原圖定位.
- The site and offline file use r175.6. The matching MCP package version is 0.175.6. This release keeps the reviewed r175.6 export formats. Since r173, boundary names and arrows are independent, main paths reduce crossings, table edits support continuous entry and the module list selects blocks in place.

# WrapItfUp r173 · 2026-12-28

[開啟網站 / Live app](https://xinyu0416.github.io/WrapItfUp/) · [離線版 / Offline](README.md#offline) · [驗證與限制 / Verification](docs/VERIFICATION-r173.md)

自 r160 以來的主要更新

- 架構圖可直接新增方塊與對外接腳, 支援 A / S / D、框選、多選、外框、草圖和自動還原草稿.
- 左側以圖、表切換. 匯入 RTL 時可還原 Top, 也可檢視部分還原的唯讀設計. 保留 v1 和 v2 工程格式.
- 加入可編輯的 Visio VSDX、MCP 畫圖與匯出, 保留進階 VBS.
- 接線表與多埠表分開處理選取及編輯. 修正背景刪除、雙擊誤觸面板、連續改名、位寬編輯及復原問題.

This update adds direct block and sketch editing, partial RTL views, editable Visio export and MCP drawing commands. It protects inactive views and read-only table labels from unintended edits. See the [verification notes](docs/VERIFICATION-r173.md) for remaining width and save limitations.

# WrapItfUp r160 · 工作區改版 / Workspace update · 2026-12-21

[開啟網站](https://xinyu0416.github.io/WrapItfUp/) · [離線版](README.md#offline) · [工作區設計](docs/WORKSPACE.md) · [驗證紀錄](docs/VERIFICATION-r160.md)

- 首頁把專案和練習分開. 從「試接一條線」開始, 大型範例和四埠子圖仍可開啟.
- Top 和子圖共用左欄檢視切換. 收合側欄時, 按鈕移到圖表上方. 子圖顯示本層的邊界接腳及實例路徑.
- 「找功能」支援 Ctrl+K、方向鍵和 Enter. 搜尋「置中」可前往訊號對齊, 多筆結果先選取. 「找訊號」仍用來查工程內容.
- 「自動走線」直接開啟預覽, 套用時可能取代手動轉折. 手動走線與外觀設定在「排版與走線」.
- 保留既有工程格式、接線、RTL、org 和圖面產生流程. Linux 通過 251/251 項測試, 包含 Python 交付腳本及 Bash 接收器. 網站與單檔離線版的 SHA-256 相同.

The sidebar and collapsed view switch now use the same destinations. The finder is scoped to the current workspace. Routing still requires confirmation before replacing manual paths. All 251 tests passed on Linux, including both delivery checks that failed on Windows. The site and offline builds match the verified HTML byte for byte.

## WrapItfUp r159

[離線版](README.md#offline) · [操作方式](README.md) · [驗證範圍](docs/VERIFICATION-r159.md)

- 介面圖與並排檢視新增「訊號對齊」. 左側及右側各自選靠上、置中或靠下, 立即預覽.
- 保留固定列距、手動間隔與群組. 增刪訊號或調整 Block 高度時自動重算位置. 側邊調整把手避開接腳.
- 每張介面圖分別儲存, 舊工程預設兩側靠上. 對齊可復原及重做, 不改接腳順序、RTL、org 或 Top 接線.
- Interface sheets support independent top, center and bottom alignment on the left and right. Settings persist in v1 and v2 workbooks. The editor, SVG and Visio VBS share the same row geometry.

## WrapItfUp r158

[開啟網站](https://xinyu0416.github.io/WrapItfUp/) · [離線版](README.md#offline) · [操作方式](README.md) · [MCP](mcp/README.md) · [驗證範圍](docs/VERIFICATION-r158.md)

- Top 常用檢視集中為架構圖、接線圖、接線表. 多埠並排和只看兩端仍可使用.
- 架構總覽可移動、改尺寸、改形狀、只展開所選介面, 並記住個別排版.
- 自動走線依實際線段調整衝突. 完整重排可為多個向上出線的水平 Block 分配走線空間. 預覽保留尺寸與品質比較.
- The editor and local MCP share overview geometry and validation. Ten MCP tools remain available. Existing v1 and v2 workbooks are supported.

# WrapItfUp r156 · AI 接線助手

[使用方式](mcp/README.md) · [驗證範圍](docs/VERIFICATION-r156.md)

- 本機 MCP 提供 10 個工具, 可開啟、建立、追線、檢查、修改、復原及匯出工程. 預設使用 stdio, 選用 HTTP 僅監聽本機.
- 網頁助手支援貼上 JSON 和可選的 6 個 WebMCP 工具. 共用預檢列出修改前後及受影響的實例. 網頁需要使用者確認才套用.
- Based on r155 fixed. Workbooks remain v1/v2. Local MCP and the editor exchange project files. No online service or client configuration has been activated by this package.

# WrapItfUp r155 離線修正版 / Offline fix

[操作方式](README.md) · [驗證範圍](docs/VERIFICATION-r155.md) · [測試明細](docs/TEST-RESULTS-r155.txt)

- 新增按實例跨層追線, 兩端互連接腳檢視與含階層連結的多頁 Visio VBS.
- 展開與收合時保留搜尋與群組條件, 即時更新符合的接腳數. 更換其中一端後「只看未接」仍同步作用在兩欄. 讀到舊檔中矛盾的狀態時, 取消兩邊的未接限制.
- 修正頁首與追線導覽獨立載入時對外層函式的依賴. 補齊測試與相符的版本鎖定檔.
- Original suite 214/214. Seven hierarchy, pin and export checks plus three filter regressions bring the total to 224/224. The two offline builds retain the r155 project format. No new file format or online deployment.
- The Linux UI run checked actual downloads. Native Windows Visio and external gen_top remain untested.

# WrapItfUp r154 · 搜尋與定位

[操作與驗證](docs/VERIFICATION-r154.md) · [離線版使用方式](README.md#offline)

從 r152 升級時會一併取得 [r153 的操作調整](docs/VERIFICATION-r153.md). 可繼續使用原有的單層 v1 和多層 v2 工程檔.

- 接線圖搜尋先顯示完整同名結果. 第一次 Enter 定位首筆, 再按才換下一筆.
- 從待接問題定位至接線表時, 等目標列顯示後才聚焦, 並標出整列.
- 直接修改後暫留超出篩選的列, 存檔保留編輯位置. 重新篩選即更新結果.
- 將圖面幾何統計集中到「圖面品質」, 保留原有檢查及匯出條件.
- 依系統架構, 群組圖, 接線圖排列檢視. 確定只有一對端點時可從系統圖直達既有的兩端檢視.
- [Ubuntu 測試 214/214 通過](https://github.com/xinyu0416/WrapItfUp/actions/runs/49468259383), 包含 Linux Bash 接收器及 18 個檔案的傳輸比對. 網站與離線版 SHA-256 相同. 另在離線 Chrome 完成操作測試, 公開四埠範例通過 4,096 項模擬比對. 外部 gen_top 未執行.

# WrapItfUp r153 · 操作調整

2026-12-15 · [操作與驗證](docs/VERIFICATION-r153.md)

- 首頁收合進階範例. 圖面設定整合外觀和走線. 同模組有多個實例時可直接切到多埠並排.
- 雙擊方塊標題或按 Enter 可進入子圖. 沒有子圖時保留原有確認步驟.
- 舊大型工程選擇先看系統架構後, 第一次切到接線圖顯示全圖. 可用「縮放 → 上一個視野」返回舊位置.
- 提早排除不符合原有走線限制的候選, 縮短背景處理時間. 工作簿格式和 RTL 生成規則維持不變.

# WrapItfUp r152 · 多層 Block 編輯

2026-12-14 · [操作與驗證](docs/VERIFICATION-r152.md)

- 子圖沿用原接線圖與接線表. 可從實例、左欄和 RTL 結構進入, 路徑列可逐層返回.
- 實例共用一份內部定義. 修改共用接線前先列出受影響路徑, 一次套用或取消. 復原使用原有操作紀錄.
- 多層工作簿採 v2, 單層仍採 v1. 逐路徑檢查參數與接腳, 完整 RTL 匯出依序列出子模組和 Top.
- 加入四埠子圖練習. 已有 RTL 的空白結構副本沿用介面, 不還原行為邏輯.

# WrapItfUp r151 · 多埠並排接線

2026-12-14 · [操作指南](README.md) · [驗證紀錄](docs/VERIFICATION-r151.md)

- 同一模組有多個實例時, 可在原接線表內切換並排顯示. 沿用介面群組、接線檢查、工程檔及復原紀錄.
- 選取範圍後可跨欄複製、貼上或指定某段數字遞增. 批次操作先預覽實際改動, 取消不寫入.
- 工程仍用 schema v1, 匯出流程延用 r150. [多層編輯](docs/HIERARCHY-PLAN.md) 屬後續規劃.

# WrapItfUp r150 · 系統架構與介面追線

2026-12-13 · [操作指南](README.md) · [驗證紀錄](docs/VERIFICATION-r150.md)

- 新增系統圖、階層圖、介面追線及 RTL 結構. 原本的架構總覽改名為「群組圖」.
- 系統圖從工作簿的實際接線建立. 選取群組間的介面可繼續追蹤通道、訊號、切片及兩端接腳. 系統圖、功能階層和單顆實例介面圖可分別匯出 SVG.
- 實例可標註功能路徑、角色、時脈、APR、註記. 支援篩選及批次套用. 左右與上下兩種接腳排列均先預覽再套用.
- Atlas SoC 示範多介面結構, fold_demo 示範實際四層 RTL. 兩者分別在獨立練習中開啟.
- 保留既有專案格式及 .org 相容語法. 分組不會自動產生子系統 wrapper, 訊號名稱無法取代協定驗證或 CDC 分析.

# WrapItfUp r149 · 大型 Top 接線與反向追線

2026-12-13 · [操作指南](README.md) · [驗證範圍與限制](docs/VERIFICATION-r149.md)

本版從 GitHub 公開版 r140 更新到 r149. 網站與離線 HTML 使用相同的原始碼和建置流程.

- 保留 .org 匯入與匯出的指令格式, 移除已停用的外部工具文件下載入口.
- 首頁可從「試接一條線」或 86 顆實例的通用範例開始. 練習使用獨立專案, 可返回草稿.
- 架構總覽整合實例間的連線, 包含未分組接腳與反向訊號. 可以依相鄰實例或指定兩端縮小範圍, 再到接線表確認完整路徑.
- 大型接線表只繪製可見範圍附近及編輯中的列. 搜尋與批次選取以完整篩選結果為準.
- 匯入可調整每個模組的實例數與同名時脈接法. 模組改名會檢查 RTL 引用, 並保留受限制來源的編輯保護.
- 接線檢查分列錯誤, 待接及提醒. 完整圖仍可能有重疊與密集交叉.
- 公開版把舊編輯器的重設範例改成 `StreamBuffer`. 已儲存的設計保留原有名稱和接線. 專案格式維持原版本.

This release adds a guided first connection and an 86-instance example. The overview includes ungrouped ports, reverse signals and pair inspection. The wiring table renders a window of the filtered result. Import options, rename checks and export feedback have also been updated. The generic `StreamBuffer` reset example is specific to this public build. See the [verification report](docs/VERIFICATION-r149.md) for the reproducible checks and limitations.

# WrapItfUp r140 — 霧玫瑰 Clock 與編輯區分離

- 採用 A 霧玫瑰: 細圓圈與方波 #A65F86, 淡底 #F8EAF1. 未啟用為灰色虛線圓, 焦點框收在點選區內.
- Clock, 方向箭頭與名稱分開配置, 左右鏡射且不限制接腳方向. 名稱編輯不再蓋住拖曳/刪除工具或相鄰訊號.
- 縮小畫面時點名稱會先放大至可讀比例. 可用「返回原視野」還原鏡頭, 不改專案間距或接線.
- 介面圖, Top 圖, SVG 與 VBS 使用共用 Clock 幾何與配色. Top 單色模式保留.
- 修正重新載入後僅物件欄位順序不同就誤擋連續復原的問題. 真正資料衝突仍會阻擋.
- [本版驗證與限制](docs/VERIFICATION-r140.md).

The selected dusty-rose Clock glyph is shared across live controls and diagram exports. Reserved hit targets and camera-based text focus keep editing local and readable. Clock type metadata, electrical inputs and generator behavior are preserved.

# WrapItfUp r139 — Clock 開關狀態辨識

Clock 未啟用時顯示灰色空心虛線圓, 啟用時顯示黑底白色方波. Hover 與焦點只標示操作外框, 避免編輯文字時看起來像已啟用 Clock. 既有顯示時機與切換行為不變.

Inactive Clock controls use a dashed outline; active controls use a black disc and a white square wave. Hover and focus do not alter the state symbol. [Verification](docs/VERIFICATION-r139.md).

# WrapItfUp r138 — 圖上名稱編輯與 Clock 標記

- 修正縮小圖面後, 右側訊號名稱的編輯框偏移與文字裁切. 左右名稱都固定接腳側邊緣, 放大的編輯框向 block 內延伸.
- 接腳旁的圓圈方波可直接切換 Clock. 取消時恢復原本類型, 包括 1-bit Data; 不改接線方向或位寬.
- 圖上操作和訊號表共用類型更新邏輯, 支援復原, 重做與專案保存.
- [本版驗證與範圍](docs/VERIFICATION-r138.md).

Right-side inline editing keeps its port-side anchor and exposes the readable input at reduced zoom. Direct Clock controls preserve the previous non-clock type, electrical data and generator output.

# WrapItfUp r137 — 訊號複製貼上

- 整個訊號使用系統剪貼簿在 WrapItfUp 與 WaveASecond 間複製貼上，每次貼上都新增。
- 波形類型、已知位寬及群組透過共用格式傳遞。目的網站沿用自己的預設與歷史操作。
- 1-bit Data 保留使用者選擇，跨站貼到 WaveASecond 使用全圖時間軸。
- 兩站共 494 項回歸測試及建置/發佈檢查通過. Chrome 已實測雙向複製貼上, 整批復原與文字/波形格分流. 41 份 RTL/org/設定產物與 r136 相同. 未重跑公司 Linux 或 Windows Visio. [完整驗證紀錄](docs/CLIPBOARD-VERIFICATION.md).

- 子模組圖與 Top 圖統一只顯示 pin 名，線段標示多位元寬度，Clock 接腳顯示圓圈方波。

# WrapItfUp release notes / 版本紀錄

## Public r136

Top 接線圖可直接編輯整條 net 名稱及各分支的圖面標籤. 選線時在畫布下方顯示 Driver 和 Load 的完整路徑. 擁擠設計可以預覽分配走線空間後的結果, 確認再套用. 接線表保留同一端點的多段切片, 同一設計的位寬解析與工作包檢查結果共用.

Linux verification attempts retain separate records for each implementation and device. An older run can be verified again without changing which generation is latest. Transfer receipts identify their package. [Verification](docs/VERIFICATION-r136.md)

## Public r135 — 2026-11-25

工作包 org 恢復分節、群組及註解。Top I/O 依原宣告次序連續列出，接線可就近核對。修正純量與等效單位元子模組接腳的回讀誤報，以及不同交付頁面顯示的參數、Empty 和 org 預覽資訊。

Individual and packaged exports use the same org layout. Section and group comments survive import and export, and active conditional sources retain their existing validation. [Verification](docs/VERIFICATION-r135.md)

## Public r134 — 2026-11-18

Top 接線圖點選單一 net 後直接並列兩端完整路徑，名稱可換行，支援多 Load 選擇與定位。一般草稿／組態狀態收於專案選單，草稿失敗或有未套用輸入時仍會直接提示。背景整理完成時釋出整列空間，幾何檢查仍可從畫布底部開啟。

The child sheet now previews, copies and downloads the same physical RTL source used by the package, including file-level directives and module bodies. Declaration-only editing and copying remain available. [Verification](docs/VERIFICATION-r134.md).

## Public r133 — 2026-11-18

新增獨立的 Group 接線圖。勾選要展示的 instance／group 後，可將目前畫面匯出成 SVG 或 PNG。群組之間的多條 net 合成一條線，保留 fanout、正反向與不同 instance 的識別。

The Top toolbar now includes a presentation view with per-instance group selection, merged edges, distinct-net counts and directional arrows. Both ends must have a group. The export uses the displayed subset. See [verification and scope](docs/VERIFICATION-r133.md).

## Public r132 — 2026-11-17

Top 外側為不同訊號保留獨立線道並擴大空間；修正把框外文字區算成可走線範圍，以及大型重新走線過久的問題。加入依完整接線資料定位的 Driver／Load、多 Load 輪巡、返回原視野；接線表改成兩端 Instance / Group / Pin 對照。

Separate Top boundary lanes and physical frame bounds replace shared escape columns. Driver/Load navigation uses the full electrical endpoint index, including offscreen loads. The connection table displays both endpoint paths while retaining inline and batch editing.

89 automated tests, release build and public-content audit passed. Full manual UI and large-project output parity remain pending; this is the same r132 application delivered for early review. Interior routing conflicts are not cleared or hidden. [Verification status](docs/VERIFICATION-r132.md) · [r130 → r132 update](docs/UPDATE-r130-r132.md).

## Public r131 — 2026-11-17

### 繁體中文

檢查頁直接列出 instance、訊號／接腳、目前設定與原因，不再需要逐項進入編輯器才辨認問題。沿用同一份驗證結果，未接線與刻意不接 NC 仍明確區分。

修正手動修復排除了空間擴張的條件，以及把所有已保存位置當成鎖定的問題。「修復線距與擴大空間」先比較原圖、擴張及重排結果，預覽圖面尺寸與衝突數；保護鎖定方塊及水平長條，只接受各類衝突都不增加的結果。套用可一次復原／重做，沒有改善時保持原圖。原精細局部修復保留為較慢的獨立入口。

實際七 instance 設計在約 5.8 秒內完成比較，線距不足 8,858 → 6,797，共線 7,493 → 5,957，安全衝突維持 0；既有 46 項未接線及 RTL 預覽保持一致。剩餘擁擠仍多，不能視為排線全部通過。大型圖初次開啟維持快速路徑，尚未完全達成歷史要求的初次自動精排。

83 項測試、離線建置與公開內容稽核通過。相關舊需求、實際瀏覽器驗證及未測環境見 [r131 驗證紀錄](docs/VERIFICATION-r131.md)。

### English

Validation now presents instance, pin, current binding and reason directly. Explicit repair restores space expansion previously excluded by the force flag and distinguishes saved positions from real layout locks. It compares expanded/rerouted candidates, accepts no increase in any diagnostic category, protects rigid control bars and locks, previews dimensions/counts, and commits one undoable operation. Slow local repair remains available separately. A supplied dense design improved spacing conflicts from 8,858 to 6,797 in 5.8 seconds with identical electrical data and RTL preview; unresolved congestion remains. All 83 tests and release builds pass. See the verification report for retained features, the incomplete automatic-first-pass goal, and external tools not run.

## Public r130 — 2026-11-17

### 繁體中文

依實際大型專案修正 r129 仍會背景逾時與一次建立全部 SVG／操作區的問題。

- 超過 200 筆 binding 的互動圖面採有限候選避障路徑與有上限的備援搜尋。停止在每次開圖時自動進行高成本的全圖線距／轉角修復，保留完整檢查及按需精細修復。
- 超過 400 個端點的畫布只建立視窗附近元素，保留跨越視窗的線；低於 35% 縮放顯示總覽。放大、平移和搜尋會恢復接腳與線名編輯。
- 完整 scene、接線模型及匯出不裁切。修正畫面外搜尋定位，保留未提交的線名草稿，編輯中避免視窗重建。
- 立即匯出 VBS 也使用背景完成的受檢圖面，補齊 Worker 保存專案所需的 Empty 設定正規化依賴。
- 78 項測試、完整 build／audit／offline build；實際專案保存前後電氣資料與 RTL 預覽逐字相同。原有 46 項未設定接腳錯誤保持不變，未宣稱可通過工作包匯出或公司工具驗證。

實測與限制見 [r130 驗證紀錄](docs/VERIFICATION-r130.md)。精細排線品質仍有改善空間；此版沒有把圖面衝突隱藏或算作通過。

### English

Dense interactive diagrams now use bounded candidate routing, keep full final checks and defer expensive global repair until requested. Viewport culling and zoom-dependent overview controls reduce DOM/painting work without trimming the model or exports. Offscreen search, inline drafts, pan/zoom restoration and immediate background VBS export are covered. A supplied design's routing completed in 2.3–2.9 seconds instead of timing out at 30 seconds in r129. Its electrical model and RTL preview remained identical after browser save; existing unconfigured pins still block normal export. See the report for scope, measurements and untested external tools.

## Public r129 — 2026-11-17

### 繁體中文

修正 Top 接線圖將避障、線距修復、交叉分析全部同步跑在操作執行緒，以及新增尚未使用的子模組仍讓全圖快取失效的問題。

- 先顯示可編輯的快速圖面；完整幾何計算交給本機背景 Worker。進度顯示目前階段，可暫停或重試。切頁取消計算，連續修改淘汰舊結果。
- 圖面快取只依 Top 用到的介面與圖面資料更新；新增未使用子模組直接進入介面編輯，不先重畫隱藏 Top。
- 路徑搜尋使用穩定優先佇列；大型圖面先限制自動修復的工作量，但仍檢查全部線路、保留所有衝突提醒。額外修復由「排列與走線」明確啟動。
- 自動背景工作 30 秒、明確的排列／VBS 工作 120 秒上限。逾時保留可操作的預覽並顯示未完成，不回到前景硬算。
- 背景結果是衍生圖面資料，不直接寫入 Undo 文件；保存／匯出把圖面快照附到副本，避免背景完成後阻斷復原。
- VBS 在背景完成正式圖面後下載；快速預覽不會冒充圖面檢查通過。RTL／工作包仍使用原有接線與產生器。
- 原有 r128 及更早的 frozen route 快照持續可讀。

實測及限制見 [r129 驗證紀錄](docs/VERIFICATION-r129.md)。這次沒有執行公司 gen_top、ASIC／FPGA 編譯、模擬或 Windows Visio。

### English

Top geometry now runs in a cancellable local worker while an interactive preview remains available. Cache keys exclude unused module definitions and source/delivery-only changes. New module sheets open without reconstructing the hidden Top. Stable heap routing replaces repeated frontier sorting. Dense graphs receive bounded automatic repair with full final geometry checks and all unresolved warnings retained; additional repair is explicit. Automatic jobs stop after 30 seconds; explicit layout/export jobs after 120 seconds.

Derived scenes stay outside the undoable document. Saving/exporting attaches a checked snapshot to a copy. Stale jobs cannot overwrite later edits. Quick scenes are never certified/exported as final VBS. Existing electrical data, generators, offline delivery and legacy snapshots remain supported. See the verification report for measured results and untested external environments.

## Public r128 — 2026-11-17

### 繁體中文

此版由可核對的 r126 原始碼重建。先前 r127 的可下載成品與完整原始碼未能取回，因此不宣稱還原原 r127。

- 圖面名稱、位寬與註解使用同一個原位編輯流程；確認後才更新設計。避免前一欄失焦重畫吞掉下一次點擊，保留錯誤草稿與游標。
- 修正欄位攔住後續 Ctrl+Z 的情況；文字歷史與專案歷史依目前狀態交接。Enter／Tab 及 Shift 反向換列／換欄。
- 工具列提供可持續使用的「多選」與清除選取；名稱最末端數字自動遞增，保留補零並跳過衝突。
- Top wire 點擊文字即可編輯；只改名稱會保留位寬，同步更新綁定、assign 與 Empty 引用。錯誤輸入在重畫後仍可修正。
- 每個 instance 可切換一般方塊／底部水平長條，寬度依其他 blocks 展開。按連接對象分區，水平訊號名稱，上／下緣 pin 可調整，分區可收合；保存與復原包含版型資料。個別 wires 仍保持獨立，不將不同訊號合併成一條 bus。
- 補齊四向 pin 的走線逃離方向與下緣安全空間；保留既有一般方塊。
- 附不含公司資料的 ControlBar 五實例範例。

驗證與限制見 [r128 驗證紀錄](docs/VERIFICATION-r128.md)。公司案例的 gen_top 執行、ASIC／FPGA 正常／Empty 編譯與模擬，以及 Windows Visio 實際執行，均未在此環境重跑。

### English

Rebuilt from verified r126 source; the prior r127 artifact/source could not be recovered. This release does not claim to restore the missing build.

Unified in-place canvas editing, stable focus/caret, invalid-draft recovery, repeated undo/redo handoff, persistent multi-select, final-digit name incrementing, and direct wire renaming with range/reference preservation. Per-instance bottom horizontal bars group pins by connected instance, retain horizontal labels, support top/bottom pin placement and independent disclosure, and persist/undo presentation metadata separately from electrical data. Four-sided routing includes a bottom escape corridor. A generic controller/four-channel example is included.

See the verification report for regression and browser evidence. Company gen_top execution, ASIC/FPGA normal/Empty compile/simulation and actual Windows Visio execution were not rerun here.

## Public r126 — 2026-11-15

### 繁體中文

- Top 接腳刪除先預覽受影響接線、assign 與 Empty 設定；整批確認與一次復原。遇到未解析來源則阻擋部分修改。
- Empty 畫面與工作包使用同一個 Empty 驗證器。舊的孤立／重複設定保留顯示，可直接移除或重新指定。
- 訊號表整批修改先呈現處理狀態、統一套用；編輯介面時不再重跑隱藏的 Top 走線捕捉，對話框避免重複送出。
- 批次接線接受 Tab 或明確的空白分隔，提供可複製範例與可直接修正的逐列來源／目的預覽。
- 接線建議檢查方向、有效位寬、signed 與 instance／通道名稱；多候選需選擇。Top output 提升收在進階區，所有選取均先預覽。
- Linux 文字傳送一次顯示目前步驟，從切換 bash 開始，明示 Enter 與接收器回報；複製、接收、SHA-256、產生及編譯／模擬分開。
- 工作包文件改用當前版本；歷史相容性檢查與本次外部執行結果分開。參數標示區分預設／覆寫，並增加不同 instance 值的保存及匯出回歸。
- 啟動完成前顯示載入狀態，避免舊介面先閃現。

驗證：54 項公開自動測試；9／27 筆刪除、10 筆新增、孤立設定修復、接線預覽與參數介面的瀏覽器操作；真實 bash 接收器以 3 批、15 段還原 18 個通用檔案並核對 SHA-256。詳見 [r126 驗證](docs/VERIFICATION-r126.md)。

**限制：未取得這次實測的原始五 instance 專案及公司執行環境，因此未重跑該案例正常／Empty × ASIC／FPGA 的公司 gen_top、編譯或接線模擬。通用五 instance 測試不能代替此驗收。**

### English

- Atomic Top-pin deletion previews and removes dependent bindings, assignments and Empty ties, with one undo.
- Shared ASIC/FPGA Empty validation exposes stale settings and supports direct removal/remapping.
- Batched interface edits avoid hidden Top routing; dialogs show work-in-progress and reject duplicate submissions.
- Editable paste previews accept Tabs or unambiguous whitespace. Conservative wiring suggestions review direction, width, signedness and channel identity; Top exposure is explicit.
- Stepwise Linux transfer starts with bash and separates clipboard, receipt, hashes, generation and compile/simulation states.
- Current-version delivery documents, explicit parameter default/override labels, persistence/export coverage, and a startup readiness barrier.

Public checks and browser QA are documented separately from external tool execution. The exact reported five-instance design and company environment were unavailable; its ASIC/FPGA normal/Empty matrix has **not** been rerun in this release.

## Public r125 — 2026-11-15

### 繁體中文

- 將公開版從單一上線 HTML 整理為 `src/`、`tests/`、`tools/`、`examples/`、`docs/` 與 GitHub Actions 的完整專案，參照 WaveASecond 的目錄責任分工。
- 產品與 repository 命名統一 **WrapItfUp**；補齊中英 README、資料模型說明、公開版邊界與驗證紀錄。
- 同一份原始碼可建置 GitHub Pages 與真正單檔離線 HTML，無第三方套件、CDN 或開發伺服器依賴。
- 保留既有功能、專案格式、生成核心和樣式順序；利用公開範例逐檔比對生成輸出與完整 HTML 還原雜湊。
- 37 項公開回歸測試。外部 gen_top 與 Windows Visio 執行仍需在相應環境另行驗證。

### English

- Reorganized the public app into maintainable source, tests, tools, examples, documentation and a gated Pages workflow, following WaveASecond's repository organization.
- Standardized product/repository naming as **WrapItfUp**, with bilingual usage/build documentation and explicit data-model and public-edition boundaries.
- Added one dependency-free builder for Pages and a genuinely self-contained offline HTML.
- Preserved runtime behavior, saved-project formats, generation code and style ordering. Compared generic delivery output and reconstructed HTML against the prior public release.
- Added 37 public regression tests. External generator and Windows Visio execution remain separate environment-specific verification steps.

## Public r124.1

Initial sanitized public distribution, generic source/sink example, and compact example placement. Private manuals, original external-tool sources, internal teaching material and proprietary stencil payloads were excluded. Published as a self-contained HTML snapshot; r125 adds the missing maintainable repository structure.
