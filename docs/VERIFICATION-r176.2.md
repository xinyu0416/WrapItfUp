# WrapItfUp r176.2 · 練習切換與暫存驗收

2026-12-29　|　Windows　|　Chrome 159.0.8154.113　|　Playwright 離線模式

## 驗證摘要

本版僅修正從練習切換到個人專案時仍停在練習模式的問題. 三個練習、兩個方塊的完整範本以及首頁 SoC 範例都透過同一個退出流程, 再執行原本的工程操作.

### 如何重測

1. 先在一般畫布新增方塊, 等待自動暫存. 從「說明」開啟任一練習, 或從「更多說明」進入兩方塊完整範本.
2. 分別使用 Ctrl+O 開啟一般專案、匯入自備 RTL 並還原 Top、開新圖或還原最近草稿. 四個入口各用新的瀏覽器環境.
3. 在切換後的工程改名, 等自動暫存後直接重新整理, 之前不按儲存. 確認右上角顯示「儲存」、練習提示已關閉、改名仍在且整份工程與重整前一致.
4. 重新整理後才按 Ctrl+S. 核對下載檔來源是 user, 無 practice- 前綴. 從最近草稿確認修改還在, 開啟其他工程時原有草稿也保留.

### 實測對照

每格依序記錄 r176.1 與 r176.2 的結果. 測試先在 r176.1 離線檔執行, 再修改程式.

| 說明入口 | 開啟專案 | 匯入自備 RTL | 開新圖 | 最近草稿 |
| --- | --- | --- | --- | --- |
| 畫兩個方塊並連線 | 改名消失 → 通過 | 改名消失 → 通過 | 改名消失 → 通過 | 清單受阻 → 通過 |
| 匯入 RTL | 改名消失 → 通過 | 改名消失 → 通過 | 改名消失 → 通過 | 清單受阻 → 通過 |
| 複製圖片到簡報 | 改名消失 → 通過 | 預選唯讀 → 通過 | 改名消失 → 通過 | 清單受阻 → 通過 |
| 兩個方塊的完整範本 | 改名消失 → 通過 | 預選唯讀 → 通過 | 改名消失 → 通過 | 清單受阻 → 通過 |

第一次完整矩陣 16/16 通過. 第二次從空白狀態開始, 最近草稿情境先建立一份草稿再開新圖, 16/16 也通過. 在 r176.1 另行重測開啟專案時, 等待專案載入完成才改名, 排除非同步載入造成的誤判.

### 練習保留與邊界情境

- 畫圖練習依序驗證第一個方塊、第二個方塊、連線與下一步按鈕的狀態.
- 從「填入練習 RTL」匯入 demo_top 仍會顯示完成提示. 先把練習 RTL 加入材料清單後再匯入也保留練習. 貼上個人 RTL, 或將練習內容換成個人 RTL, 會使用一般工程流程.
- 複製圖片練習確認程式產生非空的 PNG 並啟用下一步. 測試攔截剪貼簿寫入以免覆蓋使用者內容, 未驗證實際貼入 PowerPoint.
- 四種練習使用原退出按鈕後, 立即比對原工程, 重新整理後再比對一次. 原圖為空白時另確認退出並重整後仍顯示歡迎畫面. 追加測試起初在空白首頁等待可見的暫存狀態而逾時. 空白首頁不顯示暫存狀態, 因此另測四個入口, 直接核對退出時的原工程、重整後的歡迎畫面與空白內容. 原有的已存圖面測試未變更. 首頁 SoC 範例的原有測試也通過.

## 回歸及交付一致性

- Node 489/489, 瀏覽器腳本 31/31, 包含 30 支既有腳本及新增的 practice-transition.cjs. 既有 example-session.cjs 只改預設 HTML 版本取值, 斷言均保留.
- r176.1 與 r176.2 的 21 組 RTL 共 5,084 行、147,562 bytes, 逐位元組一致. 固定時鐘比較同一工程的 19 個下載檔, 檔名和內容皆一致. 專案檔 186,399 bytes, SHA-256 為 6b2011fec8d09109c8128c456e71316b5b2a237d93766571cb4609cea67c7bf9. 不改工程格式和寫入版本.
- dist/index.html 與離線 HTML 的 SHA-256 同為 aa93f5cea09beb21a5b362c3eebbb9bd23ca1a615f33981f8355c108865da98c. 公開版 audit-dist 通過. [逐項結果與檔案摘要](verification-r176.2.json)
- 可在已安裝 Playwright 與 Chrome 的環境重測切換矩陣. 在專案根目錄執行 `node tests/browser/practice-transition.cjs preview/WrapItfUp-r176.2-offline.html`.
- 本機沒有 npm 執行檔. 已依 release:check 的順序, 用 Node 直接執行全套測試、網站建置、公開版檢查及離線建置. 沒有執行 GitHub Actions 或上線部署. 此工程的 Linux 工作包選項不可用, 未列入下載比對. 未在其他瀏覽器、實體行動裝置、Microsoft Visio 或外部硬體設計工具測試.

## English

All 16 transitions passed in two runs. Each test reloaded the drawing before using manual save and compared the whole project. The built-in RTL exercise remains isolated. Personal imports leave practice and resume normal autosave. The existing RTL generator and workbook format are unchanged.
