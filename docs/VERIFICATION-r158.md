# WrapItfUp r158 驗證紀錄

2026-12-16 · Ubuntu 與 Windows

## GitHub Actions

[Ubuntu release:check](https://github.com/xinyu0416/WrapItfUp/actions/runs/49721195936) · [受測版本 ae5ef18](https://github.com/xinyu0416/WrapItfUp/commit/ae5ef18305e6f054b35f47da8213a61ee83502fa)

Node.js 22.16.0 執行 240 項測試, 全部通過, 0 失敗, 0 跳過. Linux 接收器與 Python 測試替身均通過. 產物稽核通過. 網站與單檔離線版的 SHA-256 相同, 也與 Windows 本機建置相符.

```text
6ea85acdde31afd44c91b456ae9e378353a64a19482587203dae48eb7dcb3340
```

## 可重現的操作

- 在內建四埠練習開啟架構圖, 拖曳方塊、改尺寸、切換直立與水平、復原與重做, 再下載並重開工程. 排版應保留, 接線表與產出的 RTL 應維持一致.
- 點合併線或 Top 標籤, 篩選介面、只展開兩端、跳到接線表. 可用 SVG 及 PNG 下載當前檢視. 系統分區與 RTL 追蹤在「系統與階層」.
- `tests/architecture-r158.test.js` 用通用設計測試一般方塊、單一及兩個水平長條的正交走線, 並在重開工程後再次檢查. 這些測例的完整重排結果沒有異網重疊、間距不足、避障錯誤或未完成的跳線. 密集工程的實際結果仍取決於接腳位置和可用空間.
- `tests/mcp-r156.test.js` 涵蓋 stdio、HTTP 與架構排版預覽、套用、匯出及復原. 在本機用 `node --test tests/architecture-r158.test.js tests/mcp-r156.test.js` 重跑這兩組測試.

## Windows 本機檢查 · Node.js 24.22.3 · Chrome 離線模式

- 使用 Node 直接執行套件腳本對應的測試、網站建置、靜態檔案稽核和離線建置. 此機沒有 npm.
- `node --test tests/*.test.js` 通過 238 / 240. r156 在相同環境為 233 / 235. 未通過的兩項仍為 delivery-r136 的 POSIX Python 測試替身與 workflow-r126 的 Linux Bash 接收器. 此機的 python3 別名無法啟動, Windows 目錄也不符合接收器要求. Linux 完整檢查使用有 Bash 和 Python 3 的環境執行 `npm run release:check`.
- `node tools/build.mjs`, `node tools/audit-dist.mjs`, `node tools/build.mjs --offline` 均完成. 網站和離線 HTML 的 SHA-256 相同.
- 自動測試包含一般、單一及兩個水平長條的正交重排, 排版獨立性、介面篩選、MCP 變更預覽、保存與撤銷.

## 限制

- 完整重排的專用通道演算法針對正交走線及向上出線的水平長條. 底部接腳、鎖定方塊或不適用的拓撲仍由一般走線流程處理. 一般背景走線可能留下線距和跳線提醒. 展開全部介面也可能有擁擠提醒.
- 總覽獨立儲存實例位置. 「系統與階層」的分析頁仍使用自己的檢視方式. 架構圖排版指令目前限 Top.
- 未執行外部產生器、真實模擬器、等價驗證或 Visio. 未連線至使用者的外部 MCP 客戶端或部署線上網站.

## English

[GitHub Actions on Ubuntu](https://github.com/xinyu0416/WrapItfUp/actions/runs/49721195936) passed all 240 tests, including the two POSIX checks, with zero skips. The Windows test run passed 238 of 240 checks. Two Linux-specific tests also failed on Windows in the previous release. The standalone and site HTML matched. The public routing fixtures check clearance, spacing and crossings after reloading the workbook. A full reroute can increase the drawing size. External generators, actual simulation, equivalence checking and native Visio execution are outside this verification.
