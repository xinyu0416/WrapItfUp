# WrapItfUp r160 工作區操作與設計

在同一個專案裡, 使用者通常會反覆切換三種工作. 看架構時先找模組關係, 接線時需要兩端, 核對時才看逐列資料. r160 讓這段路徑在 Top 和子圖都有相同的入口. [回到操作說明](../README.md).

## 快速操作 / Quick start

1. 首頁選 **試接一條線**, 依序點 tx_inst 和 rx_inst 的 data 接腳. 選 **退出練習** 回到原專案.
2. 開啟工程後用 **架構圖** 找模組, 切到 **接線圖** 追線, 再用 **接線表** 核對端點. 收合左欄後可從圖表上方切換.
3. 要調整介面接腳, 在文字欄位外按 Ctrl+K 搜尋「置中」, 選擇要改的側邊. 要重排接線, 先看 **自動走線** 預覽. 若想保留手動轉折, 取消預覽.
4. 先按 **儲存** 保留可編輯工程, 再從 **匯出** 選擇 RTL 或 org / output.cfg.

Choose **試接一條線** and click the two data pins in order, from tx_inst to rx_inst. Exit with **退出練習**. In a workbook, switch between overview (**架構圖**), wiring (**接線圖**) and table (**接線表**) using the sidebar or the controls above the canvas. Press Ctrl+K outside a text field and search for **置中** to align one side of an interface. Review **自動走線** before applying it because it can replace manual bends. Save the editable workbook with **儲存** before using **匯出** for RTL or org / output.cfg.

## 版面分工

| 區域 | 使用者的問題 | 入口和行為 |
| --- | --- | --- |
| 首頁 | 我要從檔案、空白工程或範例開始嗎? | 左邊開啟、匯入、新建或繼續, 右邊直接練習. 完整工程與其他案例保留在下方. |
| 全域列 | 這是哪一份工程? 可以復原或儲存嗎? | Top 顯示專案名稱, 子圖改顯示實例路徑. 右邊固定找功能、檢查、儲存與匯出. |
| 左欄 | 我要去哪裡? | 架構圖、接線圖、接線表、適用時的多埠並排, 再到介面. 下方是模組定義和實例. 側欄收起時, 圖表上方接手檢視切換. |
| 編輯列 | 我能對目前的圖或表做什麼? | 接線圖可以找訊號、加入實例、連續接線、自動走線. 介面圖可以加接腳和調整對齊. 表格保留篩選與批次工具. |
| 畫布與表格 | 我的選擇會改變哪些資料? | 既有接腳、顏色、群組和手動路徑沿用工程設定. 自動走線開啟前後對照, 由使用者決定是否套用. |
| 找功能 | 我只記得操作名稱或工程用語 | Ctrl+K 查操作, Ctrl+F 查目前內容. 子圖排除根層專案管理命令. 有多個符合項、下載或刪除時先選取, 讓使用者確認要執行哪一項. |

## r159 的操作問題與 r160 驗收

| 優先 | 位置和重現方法 | 影響 | 驗收 |
| --- | --- | --- | --- |
| P0 | 打開範例, 比較左欄和圖上方同名的檢視按鈕 | 使用者要猜兩套切換是否有不同作用 | 只顯示一組主要切換. 側欄開、關各走一次架構圖 → 接線圖 → 接線表, 目前頁面標示一致. |
| P0 | 進入接線圖, 尋找重新走線 | 常用命令藏在圖面設定中 | 點「自動走線」直接看到預覽. 取消後保留原設計. |
| P0 | 在 Top 介面或子模組想只改右側對齊 | 想得到「置中」卻不熟悉選單名稱 | 搜尋「置中」按 Enter, 在當前介面選擇側邊. 復原一次只撤回這次調整. |
| P1 | 查看接線表和架構圖的頂端 | 重複的導覽列和留白擠壓圖表 | 同一範例和視窗記錄可用高度, 詳見[驗證紀錄](VERIFICATION-r160.md). |
| P1 | 首次開啟首頁 | 大型範例在首次操作前就要求辨認大量工程概念 | 從首頁接好一條 32-bit 線, 再退出練習. |
| P1 | 展開多個實例並往下捲動 | 需先回到列表頂端才能切換 | 桌面長列表保留檢視切換. 窗高小於 640 px 時優先保留捲動空間. |

## 之後新增功能時

1. 先選擇功能所屬的範圍. 改變工程檔放專案, 切換工作內容放導覽, 操作目前圖表放編輯列, 只適用於選取物件的操作留在該物件附近.
2. 一個動作用同一個名稱和同一個事件處理器. 在搜尋加入舊名稱和工程同義詞, 例如「圖面設定」可找到「排版與走線」.
3. 固定工具列優先保留反覆使用的動作. 詳細的線距修復、外觀與版型調整放在相應選單. 沒有適用實例時隱藏多埠並排.
4. 把工程狀態、檢視位置及選取分開驗證. 用同一工程來回切換, 核對表格查詢、接線資料、復原和存檔重開. 帶入舊檔, 包含多實例及共用子圖.
5. 先讓第一次使用的人在沒有提示的情況下找到「只改右側置中」、「重排但先不套用」、「查看全部相同實例」. 記錄第一次點哪裡、在哪裡折返、能否獨立完成. 對多人重複找錯的命令再改名稱或位置.

## 試用後再決定

這版保留「排版與走線」、「更多」和「設計資料」. 若多人到「更多」找同一項高頻命令, 優先考慮移回該圖表的編輯列. 下一輪最值得觀察的是使用者能否區分子模組定義與實例、是否能在不開搜尋的情況下找到多埠並排, 以及收合側欄後能否順利回到 Top. 這些問題需要實際使用者回饋.

## Implementation map

- `src/workspace-ui.js` defines shared destinations. `src/workbook-view.js` and `src/hierarchy-ui.js` supply the root and nested contexts.
- `src/assembly-experience.js` supplies finder titles, aliases, availability and direct-open actions. `src/assembly-ui.js` handles keyboard navigation and dispatches commands after the dialog closes.
- `src/workbench.css` sets spacing, menus and responsive layout. Drawing coordinates and export renderers remain separate.
- `tests/workbench-r160.test.js` exercises view order, scope, aliases, direct-open policy and lesson placement. Repeat the browser exercises in [verification](VERIFICATION-r160.md) before sharing changes.
