# WrapItfUp r150 · 驗證與限制

2026-12-13

## 兩個範例

| 工程 | 使用方式 | 實測 |
| --- | --- | --- |
| Atlas SoC | 首頁選「探索 Atlas SoC」. 點 Compute 與 Fabric 之間的連線, 右側選 AXI · core0, 再選 AW. | 5 個功能子系統, 8 個介面定義, 128 顆實例, 5,920 個接腳綁定, 2,824 條 net. 原有 Top 接線檢查為 0 錯誤, 0 待接, 0 提醒. |
| fold_demo | 首頁選「四層 RTL 範例」. 搜尋 u_mix 或展開兩顆 fold_byte. | 以 Icarus Verilog 編譯實際四層組合電路. 逐一驗證 65,536 種 16-bit 輸入, 4-bit 輸出均與四個半位元組的 XOR 一致. |

## 接線與回存

- Atlas 共辨識 64 組 AXI, 16 組 APB, 32 組 Ready/Valid. Compute 與 Fabric 之間的 16 組 AXI 含 448 條正向與 176 條反向路徑. 這些數字按端點路徑計算, 與 net 數及位元總數不同.
- 以 8 個介面 stub 編譯 Atlas Top. 檢查 16 路、每路 4 組向量、每組 10 個觀察點, 共 640 次. 由測試程式驅動 stub 輸出, 核對正反向、IRQ、時脈接腳與拼接結果. 未模擬 IP 內部或驗證交易時序.
- Chrome 斷網操作通過. 搜尋 core0_awready 定位到 hub_inst_0 與 core_inst_0. 搜尋 burst_limit 可見 config_word[13:6], 點 run_enable 轉到 [15]. 可雙向切換介面、接線表與雙端圖.
- 128 顆實例展開、跨組圖層篩選、群組內追線、SVG 下載並重新解析、四層範例的子模組來源、舊版 86 顆範例的 lane13_s2_ready 均實測.
- 16 顆實例批次標記及復原, 單顆實例編輯及取消, Undo/Redo, hub0 的 80 / 78 個接腳水平排列, 另存、Ctrl+S、重新開啟皆測過. 5,920 筆接腳綁定與 Top RTL 在排版及註記前後一致.
- 桌機 1440×900、1200×760 及窄螢幕 390×844 做過畫面檢查. 窄螢幕優先顯示共同端點與每組連線, 複雜設計仍建議桌機操作.

## 自動化檢查

[GitHub Actions 的 Linux 驗證](https://github.com/xinyu0416/WrapItfUp/actions/runs/49035302368/job/150828610682) 使用 Ubuntu 與 Node.js 22.16.0, 191 項測試全部通過, 含下列兩項交付流程, 無跳過項目. 公開版稽核通過. 網頁版與離線版各為 2,326,374 bytes, 與本機試用版的 SHA-256 一致, 均為 `135acab48b5eef94e05c8752fc9cfe0dab6e7b32ca1deb20ba826a9f50346464`.

本機 Windows, Node.js 24.22.3, 共 191 項測試, 189 項通過. 28 項新測試全數通過. 兩項既有 Linux 交付流程需 Bash、python3 命令與 POSIX 路徑, 本機原測試未通過. 另以 Windows 的 Python 驗證相同移交程式、18 個檔案的雜湊與收據, 以及模擬器測試替身的檢查流程. 此結果不代表原 Linux 環境已驗收.

```sh
node --test tests/system-*.test.js
node --test tests/*.test.js
node tools/build.mjs
node tools/audit-dist.mjs
node tools/build.mjs --offline
```

## 邊界

- 結構索引只追蹤直接連線、可判讀的位元對應及等寬整線別名. 複雜運算與未配對項目請看「判讀範圍」及正式接線檢查.
- 介面分類、角色與時脈域標記供設計審查. 尚無協定驗證、自動插入轉換器、CDC sign-off、完整 SystemVerilog elaboration、實體 APR 或從功能分組重寫 RTL.
- 系統圖 SVG 匯出中心與相鄰連線. 側欄、其他群組列表及註記保留在工作簿. 原有接線圖仍可匯出 VBS. 沒有在 Visio 或外部 gen_top 執行本版.
