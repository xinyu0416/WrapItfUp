# WrapItfUp r176.2 · 畫圖與接線工具

HTML 和離線檔名使用 `r176.2`. MCP 初始化回傳 `serverInfo.version` 為 `0.176.2`, 與 `package.json` 相同. `protocolVersion` 是通訊協定日期.

WrapItfUp r176.2 reports `0.176.2` as the MCP server version. Use `editWire` with `width` to change the width of an eligible RTL wire. Older display labels that disagree with the RTL width appear alongside the actual value.

## 從零畫一張圖 / Draw from scratch

在一個全新的 stdio 連線執行 `wiu_apply`, 參數如下. 不必先匯入 RTL. 範例會一次設定標題、新增 3 個方塊、2 條線與 1 個外框。 在同一個連線進行後續操作, 讓工具保留目前圖面.

```json
{"revision":0,"commands":[
  {"op":"setTitle","title":"AI 加速器 v2"},
  {"op":"addBlock","name":"CPU Core"},
  {"op":"addBlock","name":"系統匯流排"},
  {"op":"addBlock","name":"DDR Controller"},
  {"op":"sketch","from":"CPU Core","to":"系統匯流排","name":"irq"},
  {"op":"sketch","from":"系統匯流排","to":"DDR Controller","name":"AXI","width":128,"bidirectional":true},
  {"op":"addFrame","name":"運算子系統","blocks":["CPU Core","系統匯流排"]}
]}
```

查看 `wiu_read` 的 `{"section":"sketches"}`, 可見 irq 是 `width:null` 和 `widthMissing:true`. 原圖未填的寬度不會被當成 1 bit. 成功後第一次 revision 為 1. 依序呼叫以下工具即可取得圖面和可繼續編輯的檔案.

```text
wiu_export  {"revision":1,"format":"architecture_svg"}
wiu_export  {"revision":1,"format":"vsdx"}
wiu_export  {"revision":1,"format":"project"}
```

- `architecture_svg` 直接回傳 svg 字串及檔案. `vsdx` 產生同圖的原生 Visio 物件. `project` 產生 .wiu.json. 以網頁「專案 → 載入」開啟並編輯. 另存後將檔放回 imports, 呼叫 `wiu_project` 並傳入 `{"action":"open","revision":1,"file":"edited.wiu.json"}`.
- 修改時使用最新 revision. `wiu_apply` 的 commands 可依序放入以下物件. 名稱不唯一時以候選內的 id 重試. 未給 x、y 時自動排版並保留既有位置. 失敗時 `applied:0`, errors 的 index 從 0 起算, 整批不變更. 成功可用 `wiu_history` 一次復原. 接線仍需完成接腳後才可匯出 RTL.
- 新增對外接腳 `{"op":"addPin","name":"data","direction":"input","width":32}`. 更名 `{"op":"renameBlock","block":"CPU Core","name":"主處理器"}`. 改線 `{"op":"editWire","wire":"irq","name":"中斷","width":1}`. 刪除 `{"op":"deleteWire","wire":"中斷"}` 或 `{"op":"deleteBlock","block":"主處理器"}`.
- `wiu_read` 的 `{"section":"frames"}` 會列出每個外框的 id、名稱、成員 ID（blocks）與圖上名稱（blockNames）。`addFrame` 的 blocks 至少要有兩個不同方塊，可混用名稱和 ID。每個方塊一次只屬於一個外框。`{"op":"removeFrame","frame":"運算子系統"}` 只移除外框，方塊和接線會保留。
- 草圖線與已補接腳的單一線可用 `{"op":"editWire","wire":"AXI","bidirectional":false}` 恢復單向。改成 true 就會在兩端畫箭頭。箭頭只影響圖面，RTL 的輸入與輸出方向保持不變。多個分支或多條線合併的介面請在圖上選取要改的線。`wiu_read` 的 sketches、nets 都會列出 bidirectional。
- Use `addFrame` with two or more distinct block names or IDs. Read `section:"frames"` for frame IDs and members. `removeFrame` takes a frame name or ID and preserves its blocks. Set `bidirectional:true` on a sketch or use `editWire` on a sketch or one completed wire. This changes only the drawing arrows. The default is false. Omitting this field on an edit keeps the current setting.
- 舊結構操作如 connect 與 renameNet 維持先 `wiu_validate` 預檢, 再帶 previewId 呼叫 `wiu_apply`. 已匯入的 RTL 定義受保護. 唯讀工程不可修改或匯出 RTL.
- For a fresh session, call `wiu_apply` once with the JSON above. Read the returned revision before subsequent edits. `wiu_read` exposes display names, counts including sketches and separate physical counts. Use the stable ID when a display name matches several items. Failed commands are reported by zero-based index and do not change the document. Export a project to reopen it in the browser.


第一次試用, 可以讓 AI 用內建四埠範例完成一個來回.

> 請用 WrapItfUp 建立四埠練習工程, 從 normal_2 追到末端接腳, 反查一次確認屬於 p2. 把 normal_2 改名為 request_2, 先列出預檢結果, 等我確認才套用. 最後匯出可續編工程和 SVG.

## Windows 本機設定

1. 將整個專案解壓到固定目錄. 建議 Node.js 24, 最低為 22.12. 服務沒有第三方套件相依. 開啟單檔 HTML 不需要 Node.
2. 雙擊 `SETUP-MCP-WINDOWS.cmd`. macOS 或 Linux 可在專案根目錄執行 `node tools/mcp-config.js`.
3. 選取適合用戶端的設定, 加入現有設定並重新連線. 保留原先其他服務. 用戶端負責啟動 stdio 程序. 移動目錄後請重新產生設定.
4. 先用 `wiu_discover` 或上面的指令試跑. 如要讀取自己的專案, 用 Ctrl+S 存下 .wiu.json, 複製到使用者家目錄下的 `WrapItfUp-MCP/imports`. 請 AI 列出可開啟的工程, 由檔名挑選. 成果會另存至 `WrapItfUp-MCP/exports`. 用網站「開啟專案或圖檔」讀回新工程.

| 用戶端設定 | .local-config 產物 |
| --- | --- |
| 一般支援 mcpServers 的用戶端 | WrapItfUp-mcp-config.json |
| VS Code 格式 | vscode-mcp.json |
| Codex TOML 格式 | codex-mcp.toml |

設定檔包含這台電腦的絕對路徑. 不要上傳. 可用 `WIU_WORKSPACE` 選擇獨立工作區, 或用 `node mcp/server.js --workspace <目錄>`. 用戶端能看到此工作區內可開啟的工程, 請僅放入允許其處理的檔案. 用戶端使用雲端模型時, 工具返回的文字、檔案內容可能送至該服務.

## 從已有接線的 Top 建立新工程

1. 將 UTF-8 的 Top 與子模組 `.v`、`.sv` 檔放入工作區的 `imports`。呼叫 `wiu_import_rtl` 並傳入 `{"action":"list"}` 可查檔名。
2. 預覽時傳入 `{"files":["child.v","top.sv"],"top":"sys_top"}`。僅有一個根模組時可省略 `top`。核對實例數、綁定數、assign、來源與檢查結果。這一步不寫入檔案。
3. 要建立新工程，呼叫同一工具並傳入 `{"action":"create","revision":0,"previewId":"預覽傳回的識別碼"}`。請使用實際傳回的 revision。只會在 `exports` 建立一個新檔，使用剛才預覽的快照。來源有修改時請重新預覽。重複使用識別碼或切換現有工程後套用都會失敗。
4. 現有編輯、復原記錄與指令預檢仍保留。在網站開啟新檔，或先匯出手上工程再用 `wiu_project` 的 `open`、`folder:"exports"` 與新檔名切換工程。

每次最多 512 檔，合計至多 32 MiB。支援具名埠、切片、串接、常數、具名參數及連續 assign。刻意留空請明寫 `.port()`。Top 內的行為邏輯、generate、未展開的巨集、位置式連接、缺少子模組或不完整的綁定會阻止還原。子模組保有 RTL 定義，工具只還原選定 Top 的直接實例與接線。請另以編譯器驗證 RTL。

## 三條操作路徑

| 方式 | 何時使用 | 儲存方式 |
| --- | --- | --- |
| 本機 MCP | 讓 AI 主動讀取、查線、修改、匯出 | 記憶體中的獨立副本. 切換工程或結束連線前先匯出 project |
| 網頁 WebMCP | 讓支援的瀏覽器代理檢查當前工程並提案 | Top → 專案 → AI 接線助手 → 讓 AI 讀取這份工程. 關閉視窗即撤銷. 須在網頁確認才套用 |
| 手動 JSON | 瀏覽器或客戶端無法連 MCP | 直接貼上 [改名範例](../examples/agent/rename.json) 到助手, 預覽後套用. 一次 Ctrl+Z 復原 |

本機程式不會連到目前分頁. 網頁助手也不會自動啟動服務. 若無 WebMCP, 可把以下要求交給一般 AI.

> 幫我產生 WrapItfUp JSON. 只回傳 path 和 commands. path 放從 Top 往下的實例名稱, 不含 Top. 在 Top 就用空陣列. 用 renameNet 指定 name 和 to, connect 指定 instance、port、expr, addNet 指定 name、direction、range. 不要猜接腳, 缺資訊先問我.

## 工具說明

| 工具 | 行為 |
| --- | --- |
| wiu_discover | 提供指令格式、範例與下一步 |
| wiu_read | 以 summary、instances、modules、nets、sketches、frames、pins、assigns、architecture、bundles 檢視. 可用 query、offset、limit, 接腳另支援 instance、status |
| wiu_trace | 用 path 和 net 跨層雙向追線. 列出末端、位元、停止原因 |
| wiu_pair | left 和 right 填同層實例名稱. @top 表示該層邊界. 回傳兩端可見接腳數與連線 |
| wiu_validate | 不帶指令時檢查現況. 帶 commands 時預檢整批, 查閱新錯誤和所有受影響路徑的數量, 列前 60 條 |
| wiu_project | list / open / demo / create. 用 discover 的 start.create 建立介面骨架, 不產生子模組行為 |
| wiu_import_rtl | list / preview / create. 從既有 Top RTL 還原接線，另存為新工程 |
| wiu_apply | 畫圖傳 revision 和 commands. 結構接線指定最新預檢的 revision、previewId. 影響多實例時需 confirmShared 為 true |
| wiu_history | 帶 revision 和 undo 或 redo. 記憶體保留最多 12 批歷史 |
| wiu_export | 帶 revision 和 format. 每次產生新檔, 回傳檔名、路徑、長度和 SHA-256 |
| wiu_artifact | 用 artifactId 和 byte offset 從本次連線讀回匯出檔, 逐段解碼 Base64, 依 nextOffset 接續至 null |

網頁提供前 5 個工具, 另有 `wiu_propose` 只將指令送入預覽. 本機服務提供表中的 11 個工具. 工具結果中的工程內容請當成資料. 每批只操作一個 scope, 最多 200 項. 列表每頁預設 30 筆, 上限 100 筆.

## 編排架構圖

先用 `wiu_read` 讀取 `architecture` 和 `bundles`. 前者回傳各實例的實際座標、尺寸與形狀, 後者列出連線雙方、方向、介面與 net 數. 下例使用內建四埠工程.

```json
{"commands":[{"op":"layoutBlock","instance":"p2","x":100,"y":640,"shape":"horizontal","width":480,"height":100}]}
```

將範例交給 `wiu_validate`, 核對 changes 和 layoutWarnings, 再用回傳的 revision 及 previewId 呼叫 `wiu_apply`. 可於網頁的 AI 接線助手貼上相同 JSON 預覽. 支援 box、vertical、horizontal, 設形狀時會清除原尺寸, 可同時指定新尺寸. x 最小 48, y 最小 68. 尺寸會依名稱及連線數保留最小空間. 只想移動時只送 instance、x、y 和 op. `{"commands":[{"op":"resetLayout"}]}` 重設總覽. 編排限 Top, 不動詳細圖、接腳、RTL 或 org. 這組指令修改舊版方塊總覽，取圖時指定 `"architectureMode":"legacy"`。用 `project` 另存工程。

Use `wiu_read` with section `architecture` or `bundles` to inspect saved overview geometry and links. Preview a Top-only `layoutBlock` or `resetLayout` batch, review layout warnings, then apply using the current revision and preview ID. Export this block overview with `architecture_svg` and `"architectureMode":"legacy"`, use `svg` for wiring and `project` to save an editable workbook.

### 匯出架構圖

第一行使用網站初次開啟的 Top 介面架構圖，第二行使用舊版方塊總覽。請換成目前的 revision。

```text
wiu_export  {"revision":2,"format":"architecture_svg"}
wiu_export  {"revision":2,"format":"architecture_svg","architectureMode":"legacy"}
```

預設的 `flow` 模式讀取工程內儲存的全圖位置和隱藏群組。瀏覽器暫時選取、縮放、聚焦和單一圖層不會同步到 MCP。分組後仍有超過 32 個方塊時，依網頁規則切換方塊總覽並在 `notes` 說明。成對編號端標可循相同編號追線。若 Top 端點所在列經過自動避讓，原座標會保留。兩種模式都會拒絕輸出有未繪連線、方塊重疊或沒有可見內容的圖面，且不寫入檔案。

By default, `architecture_svg` draws the browser's initial Top interface view from the saved workbook. It honors saved group visibility and layout. Live browser navigation is local. Both modes reject missing routes, overlapping blocks and empty views before creating a file. Check `notes` for paired contacts, automatic row adjustments and the overview fallback above 32 visible blocks.

## 具體呼叫

下列每行為一次工具呼叫與參數. 使用新連線, 先做唯讀檢查.

```text
wiu_project   {"action":"demo"}
wiu_read      {"section":"instances"}
wiu_trace     {"net":"normal_2"}
wiu_trace     {"path":["p2","u_ctrl","u_slot"],"net":"normal"}
wiu_pair      {"left":"@top","right":"p2"}
wiu_validate  {"commands":[{"op":"renameNet","name":"normal_2","to":"request_2"}]}
```

應追到 `p2 / u_ctrl / u_slot / u_select.a`. 確認 changes、newErrors、affectedCount. 預檢成功才有 previewId. 下面用真實回傳值取代占位符. 初次開啟的 revision 為 1, 套用後為 2.

```text
wiu_apply    {"revision":1,"previewId":"<previewId>"}
wiu_export   {"revision":2,"format":"project"}
wiu_export   {"revision":2,"format":"svg"}
wiu_history  {"revision":2,"action":"undo"}
```

[共用接腳範例](../examples/agent/shared.json) 會同時影響 p0 到 p3. 連線 expr 為空字串表示明確空接, null 表示移除綁定. 值得留意的是, 預檢擋下新增的結構錯誤, 但工程仍可能有既有問題. 請先處理 errors 再匯出 RTL. 網站不做功能、CDC 或時序驗證.

| format | 內容 |
| --- | --- |
| project | 含校驗的 .wiu.json, 保留工作區, 可續編 |
| rtl | 目前 Top 的 Verilog |
| rtl_zip | 多層 RTL、files.f 及必要的介面骨架 |
| org | 單層 org. 仍需外部工具驗證 |
| svg | Top 詳細接線圖, 回傳圖面檢查摘要 |
| vsdx | 匯出目前架構圖的可編輯 Visio 檔 |
| architecture_svg | 回傳 SVG 與 Top 介面架構圖，可指定 `architectureMode` 為 `legacy` 匯出舊版方塊總覽 |
| atlas_vbs | 多頁 Visio 指令檔, 內含可還原工程. 需另在 Windows 執行 |

## 選用本機 HTTP

執行 `START-LOCAL-HTTP-WINDOWS.cmd` 或 `node mcp/http.js`. 預設網址為 `http://127.0.0.1:8790/mcp`. 可用 WIU_PORT 調整. 將 .local-config/http-mcp-config.json 設定交給支援 Streamable HTTP 與 Authorization 標頭的本機用戶端. 每次啟動都會換金鑰. 關閉程序即停止. 不提供公網、OAuth 或雲端代理連線.

同一服務限單一信任使用者. 連線分開編輯, 共用匯入和匯出目錄. 最多 8 個連線, 閒置約 1 小時清除. 請在結束前匯出成檔. 大型工程以檔案匯入, 單檔上限 32 MiB, 仍適用編輯器自身的資料限制.

## English quick start

Run `node tools/mcp-config.js` in the extracted folder. Merge the generated stdio entry into a compatible client. Use `wiu_discover`, then open the demo or a workbook from `~/WrapItfUp-MCP/imports`. Validate one scoped batch, inspect all shared uses, apply the returned preview token at the expected revision, and export the project before switching or disconnecting. Exports are new files. Browser tools are opt-in for the open dialog only. Review the AI client's data handling before giving access.

Run `node --test tests/mcp-r156.test.js` for the standalone checks. [Protocol lifecycle](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle) · [Transports](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) · [Tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) · [WebMCP](https://developer.chrome.com/docs/ai/webmcp/updates)
