# r156 驗證紀錄

2026-12-16 · Windows · Node.js 24.22.3 · Chrome 159.0.8154.59

## 可重現的檢查

| 項目 | 本次結果 |
| --- | --- |
| `node --test tests/mcp-r156.test.js` | 11 / 11. 含子程序 stdio、實際 loopback HTTP、初始化、錯誤處理、工作區與不同連線 |
| `node --test tests/*.test.js` | 233 / 235. 原 r155 修正版在同環境為 222 / 224. 兩次未通過的是同兩個測試 |
| `node tools/build.mjs` 和 `node tools/build.mjs --offline` | 兩份 HTML 均為 2,446,487 bytes, SHA-256 相同 |
| `node tools/audit-dist.mjs` | 通過. 單檔自含, 公開頁面未加入檔案上傳程式 |

HTML SHA-256 為 `7612a54911305c4065a1fe06ad75ca291f0cd0a443bb948b9f4e9e72a6ab6e40`.

原有的 delivery-r136 透過 python3 執行 POSIX 測試替身, Windows 環境無法正確啟動. workflow-r126 的 Linux Bash 接收器不接受 Windows 路徑. 未改寫原測試或降低標準. 完整發行檢查請用有 Python 3 和 Bash 的 Linux 環境執行 npm run release:check. r155 附帶的 Linux 紀錄僅適用 r155.

## 四埠練習與本機服務

- 正向與反向查詢限定在 p2. 預檢將共用 u_select.a 從 normal 改為 alternate, 顯示四個實例. 缺少共用確認時拒絕, 確認後四處一起變更. 復原和重做各一次即可涵蓋全部實例.
- 以 8 位元常數綁定 2 位元的接腳, 預檢回報 4 個新錯誤且不產生可套用的預覽. 舊 revision、舊預覽和錯誤批次均未套用.
- 介面骨架建立、同名接腳保留、工程檔校驗、重新載入、Top RTL、階層 ZIP、org、SVG、13 頁 VBS 與分段讀回已驗. 設定測試從其他工作目錄啟動含空格路徑的 stdio 程序.
- Chrome 離線開啟四埠練習. 預設環境用 JSON 預覽、取消、套用、Ctrl+Z 及 Ctrl+Y. 實驗功能開啟時, 另以 document.modelContext 註冊 6 個工具, 執行 wiu_trace 和 wiu_propose, 停止後工具數歸零. 提案階段未改動接線.
- 本次用測試用戶端實際連線, 未變更任何人的 AI 用戶端設定. 未在第三方 AI 用戶端介面驗收, 未部署雲端, 未執行 Visio 或外部 gen_top.

## English

Local MCP checks passed 11/11. The Windows suite passed 233/235 with the same two platform-specific failures as r155. The offline and site HTML matched. Browser tools were tested with experimental support enabled and manual JSON edits were tested separately with default settings. No live deployment or external generator execution was performed.
