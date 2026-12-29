# WrapItfUp r176.1 · 離線驗收

2026-12-29. 以使用者已驗收的 B 為基準. Windows / Chrome 159.0.8154.113, Playwright 離線模式. 未發布 GitHub.

## 修正順序

1. 在修改產品前, 用 B 重現四個入口. Ctrl+O 和開新圖下載的檔名前綴是 practice-, 重新整理後修改消失. 還原草稿被練習狀態擋住. RTL 匯入後無法完成改名步驟, 等待輸入框逾時. 搜尋 u_crg 的文字右緣在 1440、1280、1024 分別是 -33、-113、-241 px 左右.
2. 修正後重跑四個入口、範例轉換及離開, 核對搜尋定位和關閉還原, 先獨立保存補修版再實作拖線. 補修版與完整預覽使用同一個 r176.1 版本標籤, 檔名以 fixes 區分.
3. 拖線走 architecture-editor.js 的 wireBetween, 共用連線 A 的輸入及 sketch 命令. 預覽、圓點及目的端標色屬於操作介面, 未新增檔案欄位.

## 操作紀錄

### 1. 個人檔案的暫存

從範例依序分開測試 Ctrl+O、匯入 RTL、開新圖、還原最近草稿. 每一次都在改名後等待自動暫存, 未按儲存就重新整理. 四次均保留名稱及工程 ID. 再下載驗證檔名無 practice- 前綴, 來源為 user, 按鈕顯示「儲存」.

### 2. 離開或採用範例

先畫一顆方塊再開範例. 修改後按「離開範例」會還原原圖, 範例修改沒有出現在最近草稿. 改按「用這個範例開始」會保留修改、產生新的工程 ID 並開始暫存. 重整後可找回原圖和新副本.

### 3. 七個方塊的 SoC

首頁及「專案 → 範例」都進入架構檢視. 範例包含 CPU、DMA、AXI 互連、DDR 控制器、AXI 轉 APB、UART 和計時器. 可看見 64b 資料輸入與 128b DDR 讀寫. 原本的兩方塊範本在「說明 → 更多說明」.

### 4. 搜尋超寬方塊

soc_full.v 搜尋 u_crg, 目標寬 1889 px. 1440、1280、1024 三種視窗下名稱完整可見, 不與動作列重疊. Esc 後回復原視角, 比對工程沒有變化.

### 5. 圓點拖線

從左右兩側分別拖到目的方塊, 預覽線與目標標色正確. 放到空白、拖到一半按 Esc 或在輸入框按 Esc, 整份工程均不變. 直接拖邊緣非圓點處仍能移動方塊. 連線、移動均已驗證復原, 連線另驗證重做.

### 6. 選取、拖曳與改名

1440 × 900、1280 × 720、1024 × 700 各點 10 個不同方塊. 縮放、平移、方塊和固定工具位置變化均為 0. 雙擊改名、直接移動未選取的方塊和復原均通過.

### 動作數

| 方式 | 三個具名方塊 | 進入模式 | 兩條線指定端點 | 線名與 Enter | 合計 |
|---|---:|---:|---:|---:|---:|
| B 與本版 A 鍵 | 9 | 1 | 4 | 4 | 18 |
| 本版拖線 | 9 | 0 | 2 | 4 | 15 |

由左側工具開始, 一次按下拖至放開算一次, 單純移動游標不計. A 鍵驗證 1440 與 1280, 拖線另驗證 1024. 範例 1440、1280、1024 的倍率為 86%、76%、60%, 圓點命中區均為 18 × 18 CSS px. 另在 1024 檢查英文提示及兩個按鈕, 在 soc_top_only.v 唯讀圖確認沒有圓點.

## 測試結果

489 / 489 項 Node 測試通過, 瀏覽器腳本 30 / 30 支通過 (含獨立重跑). 其中 27 支沿用 B 的驗證, 3 支新增. 離線版與 dist/index.html 內容完全相同.

第一次平行測試中, drawing-workflow 未通過. drawing-workflow 回報從架構和表格輸出的 PNG 不同. 該次原圖未留存, 原因未確認. 另存下載檔後解碼比較, 1440 與 1024 兩組均為 0 個像素差異. 相同 HTML 與原測試獨立重跑通過, 未放寬檢查或變更匯出器.

- 21 組 RTL, 5,084 行, 147,562 bytes, 與 B 比對無差異. soc_with_groups.wiu.json 使用同一固定時間匯出 19 份, 檔名和每一個位元組皆相同. 專案檔 186,399 bytes, SHA-256 6b2011fec8d09109c8128c456e71316b5b2a237d93766571cb4609cea67c7bf9.
- 前後 src 內 JS 原始碼統計, addEventListener 的 keydown 44 → 44, 其中以 window 或 document 直接呼叫的有 20 → 20. stopImmediatePropagation 文字出現次數 91 → 91.
- 測試資料、每支測試的結果、畫面座標與下載雜湊保存在 [verification-r176.1.json](verification-r176.1.json). 歷史的 verification-data.json 是 B 版資料.
- 本次以 Node 直接執行 node --test --test-concurrency=2 --test-reporter=tap tests/*.test.js, node tools/build.mjs --offline, node tools/build.mjs 和 node tools/audit-dist.mjs.

## 測試入口調整

以下四支測試需要原本的兩個方塊. 透過 helpers/controls.cjs 的 template 從「說明 → 更多說明 → 兩個方塊的完整範本」開啟, 保留原斷言.

| 測試 | 保留的行為 |
|---|---|
| edit-regressions.cjs | 編輯、復原與既有工程檢查 |
| panelguard.cjs | 雙擊與面板事件目標 |
| pin-drop.cjs | 兩個方塊落點、不同拖曳距離 |
| workspace173.cjs | 舊工作區操作及專案隔離 |

新增 tests/browser/example-session.cjs、wide-search.cjs、drag-wire.cjs. 第一個參數為 HTML 路徑, wide-search 另需第二個參數指向 soc_full.v. 執行需有 Playwright 與 Chrome. 不在專案散布外部驗收 RTL. Node 測試未修改.

## 限制

這份工程的 Linux 工作包不可用, 未納入 19 份比對. 實機觸控、其他瀏覽器及 Microsoft Visio 未測. 新範例能產生 Verilog, 接線檢查零錯誤. 自訂實例名有原本的 ORG_CUSTOM_INSTANCE 提醒, 未執行公司內部流程. 未修改接線規則、走線排版、RTL 或儲存格式.

## 離線 HTML SHA-256

- B 版 1df0fd8db9cfca1e895ef0254153330d8d63eeaf2cc9cf73149e660e17b6414f
- 補修版 13e10f37538bb24eac3f4ccd0dd686989a4d876508eedb232a5d3fcdd322a1e2
- 完整版 0866556667771e6b4718f5109f24c4d3bbaf041825144e6c229facf42f13db96
