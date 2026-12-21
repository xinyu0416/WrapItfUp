# WrapItfUp

**r160** · [開啟網站 / Live app](https://xinyu0416.github.io/WrapItfUp/) · [繁體中文](#繁體中文) · [English](#english) · [離線版 / Offline](#offline) · [建置 / Build](#build) · [版本紀錄 / Changes](RELEASE_NOTES.md) · [驗證 / Verification](docs/VERIFICATION-r160.md) · [AI / MCP](mcp/README.md)

從 [線上編輯器](https://xinyu0416.github.io/WrapItfUp/) 或[離線版](#offline)開啟「開啟專案或圖檔」, 載入既有的 `.wiu.json`. r160 保留單層 v1 和多層 v2 工程格式. 從 r154 升級也會取得跨層追線、兩端篩選、多頁 VBS 及本機 MCP.

WrapItfUp 讓你在瀏覽器定義模組介面, 組裝 Top, 追蹤 Driver / Load, 並匯出 RTL 和圖面. 可直接開啟網站或使用單一離線 HTML.

Design Verilog interfaces, connect module instances, trace nets and export RTL or diagrams. The editor runs locally in your browser.

[Linux · 251/251 測試通過 / All tests passed](docs/VERIFICATION-r160.md) · [離線版 SHA-256 / Offline checksum](#offline)

## 繁體中文

### 工作區導覽

第一次使用可以從首頁點 **試接一條線**. 先點左側 tx_inst 的 data 接腳, 再點右側 rx_inst 的 data 接腳. 選 **顯示全部** 回到完整接線圖, 或用 **退出練習** 回到原本的專案.

| 想做的事 | 從哪裡開始 |
| --- | --- |
| 看哪些模組有連接 | 左欄 **架構圖**, 點線上的數字查看訊號 |
| 追一條線、接線或重排路徑 | 左欄 **接線圖**, 用圖上方的 **找訊號**、**只看兩端** 或 **自動走線** |
| 搜尋接腳與批次修改 | 左欄 **接線表**. 有相同模組的多個實例時, 可在完整檢視選 **多埠並排** |
| 畫介面或改訊號位置 | **Top 對外接腳** 或左欄的子模組名稱, 再選 **訊號對齊** |
| 編輯下一層 | 點 **進入子圖** 下的實例. 子圖左欄有 **邊界接腳**, 左上角路徑可返回 |
| 存檔與交付 | 上方 **儲存** 下載可編輯的工程. **匯出** 選 RTL、org 或工作包 |

收合側欄時, 檢視按鈕移到圖表上方. 忘了功能位置, 點上方 **找功能** 或在文字欄位外按 **Ctrl+K**. 試搜「置中」、「自動走線」或「MCP」. ↑↓ 選擇, Enter 開啟, Esc 關閉. 有多個結果時, 第一次 Enter 只移到第一筆. 子圖只列出適用於目前層級的操作. [工作區操作與設計](docs/WORKSPACE.md).

### 介面圖的訊號對齊

打開「Top 對外接腳」或子模組, 在「介面圖」或「並排」按 **訊號對齊**. 左側和右側可分別選 **靠上 / 置中 / 靠下**. 例如左側有 12 個訊號, 右側只有 3 個, 可只把右側改為置中. 點圖面或按 Esc 收起.

每個模組分開記錄, 舊圖預設靠上. 間隔列會一起移動, 增刪列或調整方塊高度後會重新對齊. Ctrl+Z 可復原, Ctrl+S 儲存專案. 這項設定不更改接腳順序、RTL、org 或 Top 接線圖.

### 架構圖與走線

1. **架構圖** 依實例合併連線. 線上的數字代表不同 net 的數量, 雙向箭頭表示兩個方向都有流量或有雙向接腳. 方塊內的 Top 代表對外接線. 拖曳方塊可移動, 拉右下角可改尺寸. 點方塊可切換一般、直立、水平. 選取後方向鍵可微調, Shift 加快移動. 按「自動排列」重置總覽, Ctrl+Z 可復原.
2. **查一條線** 時點數字、線段或 Top. 可選介面、搜尋接腳或 net, 再按「只展開這兩端」查看介面圖. 要核對完整接腳, 可選一個訊號按「只看兩端」或「接線表」. 「展開全部介面」保留完整群組圖, 密集工程建議先查兩端. 系統分區、階層與 RTL 追蹤移至「系統與階層」.
3. **排版分開儲存**. 總覽、展開介面、詳細接線圖各自保留位置. Ctrl+S 下載 .wiu.json 後可再開啟. 總覽的形狀只用於呈現, 不會重排詳細接腳或改寫電氣連線.
4. **接線圖** 載入後先做局部自動走線. 有線距或跳線提醒時可按「修復預覽」保留手動線, 或在「自動走線」比較完整重排. 後者套用時可取代手動轉折. 請先比較預覽的尺寸、線距、異網重疊及未完成跳線. 鎖定位置、可用空間和接腳方向可能限制整理效果.

### AI 接線助手

在 Top 開啟 **專案 → AI 接線助手 · MCP**. 點「帶入改名範例」即可看修改前後的名稱和接腳數. 關閉視窗會放棄提案, 套用後按 Ctrl+Z 可整批復原.

- **直接讓 AI 操作工程**. 解壓整包, 執行 [SETUP-MCP-WINDOWS.cmd](SETUP-MCP-WINDOWS.cmd), 將產生的設定加入支援 MCP 的用戶端. 可先說「用 WrapItfUp 的四埠範例追 normal_2, 告訴我終點, 暫時不要改線」. [安裝及實例](mcp/README.md)
- **在網頁看提案**. 支援 WebMCP 的瀏覽器可在助手內開放本次讀取. 其他環境可直接貼上 [JSON 範例](examples/agent/rename.json). 關閉視窗會停止網頁授權. 獨立服務和瀏覽器透過工程檔交接.

### 從一條線開始

1. 在首頁選 **試接一條線**, 點選 `tx_inst.data` 和 `rx_inst.data`. 兩端都是 32 bit. 練習完成後可回到原本的草稿.
2. 要建立自己的專案, 選 **新建專案** 或 **匯入 RTL**. 匯入時可指定各模組要放幾個實例, 也能只保留模組定義. 同名時脈可先比較共用或分開接線的結果.
3. 到 Top 檢查接線. 分別確認錯誤, 待接項目與提醒, 再匯出所需的檔案.
4. 用 **Ctrl+S** 或 **⌘S** 下載 `.wiu.json`. 這份檔案保留設計與工作區, 可從 **開啟專案或圖檔** 繼續編輯. 換電腦或清除網站資料前請先備份.

### 四埠練習

從 **更多範例 → 四埠子圖練習** 開啟共用子模組. 先試著找出 P2 的控制訊號送到哪個接腳.

1. **跨層追線**. 在 Top 選「架構圖 → 系統與階層」搜尋 `normal_2`, 選取訊號後按「跨層追線」. 依序可看到 Top、p2、u_ctrl、u_slot, 最後是 `u_select.a`. 點線名可看該層接線圖, 點末端接腳會定位到接線表. 從子層的 `normal` 反查也能回到 P2. 同一份模組被使用四次, 仍按實例分開追蹤.
2. **只看兩端**. 在架構圖 → 系統與階層選取只有一對端點的連線, 按「只看兩端」. 兩邊都只留下彼此有接線的接腳. 按「顯示其他接腳」可補線, 按「只看互連」收回. 沒有互連時保留全部接腳. 輸入搜尋字串或選擇群組後, 展開與收回都會保留條件, 括號為符合目前條件的額外接腳數. 要看全部接腳, 請按「清除篩選」. 「只看未接」同時作用在兩欄, 切換為互連模式會關閉它. 這些檢視不會增刪接線.
3. **多頁 Visio**. 按 Top VBS 旁的下拉箭頭, 選「多頁 Visio · 全部階層」. 子圖上方的「多頁 Visio」及「檢查全案」也能開啟同一份清單. 核對 13 頁後下載 VBS. 在裝有 Visio 且允許執行 VBScript 的 Windows 上執行, 預期在同一資料夾建立 .vsdx. 方塊標題連到子頁, 「上一層」返回該實例的父頁. P2 預期走 P001 → P008 → P009 → P010, 返回時從 P010 回 P009.

跨層追線依結構接線、直接 assign 和可解析的位元關係走訪. 遇到邏輯運算、黑盒或外部 RTL 會停在邊界. 修改共用定義仍會影響其他實例, 套用前請看受影響路徑. 多頁圖採固定圖形及快速走線, 移動方塊後不會自動重拉線. 匯出的 VBS 含可還原的工程資料, 請依工作簿的分享範圍保管. 本次只驗證 VBS 內容, 尚未實機開啟 Visio.

### 大型工程的閱讀與修改

- 接線圖的「找訊號」優先列出完整名稱. 第一次 Enter 定位首筆, 再按 Enter 往後, Shift+Enter 往前. 「全部取代」仍作用於全部符合的名稱.
- 從匯出頁按「定位問題」會將游標移到對應接腳. 接線表直接改值後, 超出原搜尋或未接條件的列會以藍色暫留, 直到變更篩選或離開表格. 全選只勾選符合條件的接腳.
- 「圖面品質」列出間距與交叉等排版細節. 電氣檢查與匯出條件不變.

### 逐層編輯 Block

從首頁的 **更多範例 → 四埠子圖練習** 開始. 雙擊接線圖上的方塊標題, 依序進入 **p2 → u_ctrl → u_slot**. 也可從左欄進入. 上方顯示實例路徑, 點任一層可返回. 在「接線表」修改 `u_select.a` 後按 Enter, 先確認四條共用路徑. 按「關閉」會放棄本次改線.

- 自己的設計可從畫布選取實例, 按「進入內部」, 或在該方塊標題有焦點時按 Enter. 沒有子圖時可沿用接腳建立. 匯入 RTL 的結構副本只複製介面與參數, 不複製行為.
- 在任一層儲存會下載整份工程. 單層維持 v1, 建立子圖後改存 v2, 請用 r152 或後續相容版本開啟.
- 「匯出」會核對各條路徑, 結構錯誤可回到所在層. 完整 RTL ZIP 依相依順序附上 `files.f`. 黑盒只附介面骨架. 原有單層工程保留原匯出流程.

### 多埠並排

工程有同一模組的多個實例時, 在完整檢視的左欄點 **多埠並排**. 點 **接線表** 可切回單列編輯. 點選模組和已定義的群組. 點列名選取一整列, 點左上角選取畫面中的所有接腳和實例. 接腳按介面順序排列, 實例按工程順序排列.

- 從 Excel 貼上時先點左上角第一格. 空白保留原值, `NC` 代表刻意不接, `UNSET` 清除設定. 試算表不含標題列與接腳欄.
- 拖曳或按 Shift 選取範圍. 「向右填滿」逐列複製最左欄. 「編號 +1」從最左欄依欄位順序遞增, 多段數字要先選哪一段. 支援單純線名. 切片和運算式可直接貼上.
- 批次操作只列有改變的接腳, 核對原值和新值後再套用. 篩選預覽不會縮小套用範圍. 一次 Ctrl+Z 可復原整批. 雙擊或 F2 編輯單格, Enter 往右, Tab 往下, Esc 取消, Ctrl+F 搜尋.
- 先確認最左欄和埠序. 同位寬訊號可以有多種合理接法, 編號填滿不判定設計意圖.

### 從系統追到位元

1. 開啟離線版, 選 **探索 Atlas SoC**. 這是 128 顆實例的通用接線練習. 系統圖以 Fabric 為中心, 每條線將兩組間的連線合併. 點線查看介面, 點方塊切換中心.
2. 選 **Compute ↔ Fabric** 的 `AXI · core0`, 按 AW, 點 `core0_awready`. 確認訊號由 hub 送回 core, 再按 **定位接線表** 查看實際接腳. 也可以直接在系統搜尋欄輸入線名並按 Enter.
3. 搜尋 `burst_limit`. 右側位元對照會顯示它接到 `config_word[13:6]`. 點其他分支即可切換.
4. 在 **階層圖** 選分組方式, 或用 **批次分組** 篩選實例後一次寫入功能路徑、角色、時脈域或 APR 分區. 路徑用 / 分隔. 各維度獨立, 儲存在 .wiu.json. 所有圖面設定都能與原有 Top 接線並用.
5. 從首頁另開 **更多範例 → 四層 RTL 範例**, 展開具名例化並搜尋 `u_mix`. 點 `xor_nibble` 查看其模組. Atlas 僅提供子模組介面, 這個小範例另附完整 RTL.

介面分類依接腳名稱和訊號方向推測. 命名建議、時脈標記、排版及分區不會改寫 RTL 階層. 在實際交付前請另外核對時脈跨域與協定行為.

### 在 86 顆實例中追一條反向 ready

選 **更多範例 → 大型範例 · 86 顆實例** 開啟 `nic_14lane`. 這個通用範例有 8 個模組定義, 86 顆實例, 3,619 筆接腳連接及 1,704 條 net.

1. 在 **架構圖** 找到第 13 路的 parse 和 classify. 兩者之間的 17 條 net 包含正向資料和反向 ready.
2. 到 **接線表** 的搜尋欄輸入 `lane13_s2_ready`. 應只剩兩筆. 從下表可以看出, 下游的 classify 會通知上游的 parse 是否能繼續送資料.

| Net | Driver | Load |
| --- | --- | --- |
| `lane13_s2_valid` | `rx_parse_inst_13.out_valid` | `rx_classify_inst_13.in_valid` |
| `lane13_s2_ready` | `rx_classify_inst_13.in_ready` | `rx_parse_inst_13.out_ready` |

3. 要核對局部接線, 在總覽選取目標 net 並按 **只看兩端**. 用 **顯示全部** 返回整體範圍. 未分組的訊號也會出現在總覽中.

大型接線表只顯示視窗附近與編輯中的列. 請用表格的搜尋欄查完整專案. 瀏覽器的頁內搜尋只能看到目前載入的文字. 完整圖仍可能有密集交叉, 建議先從架構圖縮小範圍.

### 編輯與匯出

| 工作 | 操作 |
| --- | --- |
| 變更接腳 | 圖上點名稱, 位寬或註解即可編輯. Esc 取消. 點方波圖示可切換 Clock 標記. |
| 訊號交換 | 複製完整接腳或訊號列, 貼到 WaveASecond. |
| 追線與改名 | 在完整圖選線查看 Driver 和 Load. F2 改 RTL 線名. 雙擊線段可加圖面標籤. |
| 調整配置 | 個別實例可設為水平長條. |
| 復原與重做 | Ctrl / ⌘ + Z 復原, Ctrl / ⌘ + Shift + Z 重做. 在文字欄位內優先處理文字操作. |
| 交付 | 可選 Top Verilog, Empty / stub, `.v.org`, `.output.cfg`, Linux 工作包或 Visio VBS. 圖面可匯出 SVG / PNG. |

交付到 Linux 時, 依序執行 `bash`, 接收器, 資料批次及 `CHECK`. 貼回接收端紀錄核對檔案數與 SHA-256. 外部 gen_top / gen_empty 工具由使用者提供. 生成, 編譯, 模擬與等價驗證須分別核對結果. VBS 需在 Windows / Visio 環境執行.

## English

### Find your way around

Use **試接一條線** to connect the highlighted data pins in the practice design. Choose **退出練習** to leave it. Use **新建專案**, **匯入 RTL** or **開啟專案或圖檔** for your own work.

- The sidebar holds **架構圖** (overview), **接線圖** (wiring), **接線表** (table), and **Top 對外接腳** (interface). In a child scope, use **邊界接腳** for boundary ports. Collapse the sidebar to move the view switch to the top of the drawing or table.
- The top bar holds project controls, undo, checks, save and export. Tools above the canvas act on the current view. In the wiring view, **自動走線** previews a new route before you apply it.
- Click **找功能** or press **Ctrl+K** outside a text editor. Try “align”, “autoroute” or “MCP”. Use the arrow keys and Enter to choose a result. With several matches, the first Enter only moves focus. Escape closes the finder. See the [workspace guide](docs/WORKSPACE.md).

### Signal alignment on interface diagrams

Open the Top interface or a module. Choose **訊號對齊** in the diagram or split view, then select **靠上** (top), **置中** (center) or **靠下** (bottom) independently for each side. Click outside or press Escape to close. Each sheet remembers its choices. Older sheets start at the top.

Each column moves as a unit with its spacers, labels and groups. Changing the row count or block height recalculates the offset. Ctrl+Z undoes an alignment change. Ctrl+S saves the workbook. Alignment leaves declarations, RTL, org and Top wiring unchanged.

### Architecture and routing

Start in **架構圖**. Drag a block to move it or drag its corner to resize. Use the selected block's presets for a standard, tall or wide shape. Click a bundle count or Top badge to inspect directions, filter an interface and follow a net to its pin pair or table. **系統與階層** opens system partitions, hierarchy and RTL tracing. Ctrl+S preserves the overview separately from the wiring drawing.

The background router favors a compact view. **修復預覽** preserves manual paths. **自動走線** can replace manual bends when applied. Compare the size, spacing, overlaps and unresolved crossings in the preview. A dense design can still need more space. The MCP client can read the overview, preview layout changes and export a standalone SVG.

### AI wiring assistant

Use **專案 → AI 接線助手 · MCP** in the Top editor. Paste an edit batch or explicitly enable the six browser tools in a WebMCP-capable browser. Review affected paths and click Apply. One Undo restores the batch. The [standalone MCP server](mcp/README.md) has ten tools over stdio or optional loopback HTTP. It works on a private copy and exchanges workbooks with the browser. Only connect a client approved to handle the project.


### Start a design

Open the offline HTML and choose **試接一條線** to wire the two 32-bit data ports, or **開啟完整範本** for a connected example. To start your own design, choose **新建專案** or **匯入 RTL**. Import module definitions alone or set the instance count for each module. Review shared clocks before applying the import.

Use the Top views to edit connections and check errors, open pins and warnings. Save a `.wiu.json` workbook with Ctrl+S or ⌘S to preserve the design and workspace. A standalone Top Verilog export omits the editor state.

### Hierarchy review

- Open the four-port example, search for `normal_2` in the system view and select **跨層追線**. A net button opens the diagram for that occurrence. A terminal opens its wiring row. Tracing stops at external RTL or logic operators.
- Select **只看兩端** to show mutual pins for the chosen pair. **顯示其他接腳** reveals the other matching pins without clearing search or group filters. The count includes only matching extras. The unbound-only checkbox applies to both columns and turns off when switching to mutual pins. A new pair with no links starts with every pin visible.
- From the **Top VBS** dropdown, choose **多頁 Visio · 全部階層**. Review the paths before downloading the script. A Windows computer with VBScript and desktop Visio is needed to create the drawing. The script embeds workbook data. It uses fixed shapes with page hyperlinks. Windows execution is pending.

- Graph search ranks exact names first. Enter locates the first result, then cycles forward. Shift+Enter goes back. Replace All still covers all matches.
- Locate from export focuses the pin editor. Inline edits that no longer match the active filter remain visible in blue until the filter changes or the sheet closes. Select All targets matching pins.
- **圖面品質** contains the drawing diagnostics. Connectivity checks and export rules are unchanged.

### Shared blocks and multi-port wiring

Choose **更多範例 → 四埠子圖練習** to explore four shared port paths. Double-click the block titles in order (p2 → u_ctrl → u_slot) and edit the existing wiring sheet. Shared electrical changes list affected paths before approval. Save from any level to download the whole design. Single-level files stay at schema v1. Workbooks with structural bodies use v2. Export validates each reachable path and emits one file per generated definition, plus a compilation list. External behavioral RTL is never inferred from the port list.

Select **多埠並排** in the sidebar or collapsed view switch to compare repeated instances. Click **接線表** to return to individual rows. Select a named group, click the corner to select visible cells, or use Shift for a rectangle. Paste tab-separated expressions without headers. Blank cells stay unchanged. Use NC for an intentional open and UNSET for unconfigured pins. Preview the proposed writes before applying a batch. Ctrl+Z undoes the whole batch. Numbering follows column order from the leftmost cell. Check the selected numeric field and the instance order first.

### Explore a system

Open **探索 Atlas SoC** to explore five subsystems with 128 instances. Follow a group connection to an interface and channel. Search for `core0_awready` to trace the return path, or `burst_limit` to inspect the packed input. **四層 RTL 範例** is a separate working four-level Verilog design. Functional paths, clock labels, layout roles, APR tags and notes are workbook annotations. Protocol grouping uses naming heuristics. The structural scanner intentionally reports limits for unsupported constructs.

### Trace a reverse signal

Choose **更多範例 → 大型範例 · 86 顆實例**. In **接線表**, search for `lane13_s2_ready` using the table search box. Exactly two of the 3,619 bindings should match. The classifier drives `in_ready` back to the parser's `out_ready`, opposite to the valid signal. The architecture overview (**架構圖**) groups links between instances and includes ungrouped pins. Choose **只看兩端** to focus on the endpoints and **顯示全部** to restore the full scope.

The table renders a window of rows. Its own search and bulk selection use the entire filtered result. For a dense project, trace a pair in the overview before opening the full drawing.

### Export and verify

Select a wire and press F2 to rename the net. Double-click a branch to add a diagram label. Save the workbook before exporting Verilog, Empty stubs, org / output.cfg, a Linux package, or Visio VBS. On Linux, run the receiver, paste the batches and use `CHECK` to confirm file counts and hashes. Run generation, compilation and simulation separately.

## Offline

**下載單檔版**　從 [GitHub Actions](https://github.com/xinyu0416/WrapItfUp/actions/workflows/pages.yml?query=branch%3Amain) 開啟 `main` 上成功的 r160 執行紀錄, 在 **Artifacts** 下載 `WrapItfUp-r160-offline`. 解壓縮後直接開啟 `WrapItfUp-r160-offline.html`. 請從「開啟專案或圖檔」載入先前儲存的 `.wiu.json`.

**Download the offline app**　Open a successful r160 run on `main` in [GitHub Actions](https://github.com/xinyu0416/WrapItfUp/actions/workflows/pages.yml?query=branch%3Amain). Under **Artifacts**, download `WrapItfUp-r160-offline`, unzip it and open the HTML file. Use **開啟專案或圖檔** to load a saved workbook.

**Code → Download ZIP** 取得原始碼. 若離線成品已過期或無法下載, 可照下節建置. The source ZIP contains the editable project. If the artifact is unavailable, build the single HTML file below.

r160 離線版 / Offline SHA-256

```text
3b407de497c45f8e6eab9bca1e1fe95f6dcde8a3f95a1935bec6a364949f6e52
```

## Build

建置使用 Node.js 22.12 以上及 npm, 無第三方 npm 套件依賴. 完整 251 項測試需在有 Bash、Python 3 的 Linux 環境執行. 只需要離線版時, 在原始碼目錄執行 `npm run build:offline` 即可.

Use Linux with Bash and Python 3 for the full 251 checks. Rebuild with Node.js 22.12+ and npm from the extracted project directory. To build just the offline editor, run `npm run build:offline`.

```sh
npm run release:check
```

| Command | Result / 用途 |
| --- | --- |
| `npm run dev` | Serve the source at [localhost](http://127.0.0.1:4173/) / 本機開發 |
| `npm test` | Run the included regression tests / 回歸測試 |
| `npm run build` | Build `dist/index.html` / 網站版本 |
| `npm run audit:dist` | Check the generated page for external resources and restricted assets / 公開版檢查 |
| `npm run build:offline` | Build `preview/WrapItfUp-r160-offline.html` / 單檔離線版 |
| `npm run preview` | Serve the built site / 預覽網站 |

網站與離線版共用同一份原始碼和建置流程. `dist/index.html` and `preview/WrapItfUp-r160-offline.html` are built from the same source and work without a CDN.

## 專案內容 / Package

- [index.html](index.html) + [src/](src/) — editor sources
- [tests/](tests/) + [tools/](tools/) — full regression suite and build tools
- [docs/WORKSPACE.md](docs/WORKSPACE.md) — 工作區操作 / workspace guide
- [docs/VERIFICATION-r160.md](docs/VERIFICATION-r160.md) — current coverage and limits
- [mcp/README.md](mcp/README.md) — local MCP setup, client configuration and examples
