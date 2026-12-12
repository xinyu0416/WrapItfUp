# WrapItfUp Public r149 · 驗證紀錄 / Verification

2026-12-13 · [操作指南](../README.md) · [版本紀錄](../RELEASE_NOTES.md)

## 可重現的檢查

在 Linux 環境使用 Node.js 22.12 以上, npm, Bash 和 Python 3. 僅跑內建大型範例測試可直接執行第一行.

```sh
node --test tests/large-project-r149.test.js
npm ci
npm run release:check
sha256sum dist/index.html preview/WrapItfUp-r149-offline.html
```

## 本機結果

| 檢查項目 | 觀察結果 |
| --- | --- |
| 網站與離線建置 | 兩份 HTML 逐位元組相同, 各 2,205,148 bytes. |
| 公開版檢查 | `node tools/audit-dist.mjs` 通過. 外部工具資產為空, 沒有外接 script, stylesheet 或設計上傳程式. |
| .org 相容性 | ExampleTop 的單檔, Linux 工作包, ASIC 及 FPGA 版 .org 和 r140 公開快照逐位元組相同. 重新匯入後為 2 個實例, 3 條 net, 7 筆接線. |
| Chrome 158 離線, 1440 × 900 | 首頁可啟動. 「試接一條線」連接兩個 32-bit data 接腳後, 待接和提醒歸零. RTL 預覽中兩個實例均為 `.data(stream_data)`. |
| 大型範例 | `nic_14lane` 含 8 個模組, 86 顆實例, 3,619 筆接腳連接和 1,704 條 net. 表格搜尋 `lane13_s2_ready` 得到 2 筆, 與電路模型一致. |
| 反向接線 | parse 和 classify 間有 17 條相異 net. 交換兩端檢視順序後, ready 仍由 classify 驅動, valid 仍由 parse 驅動. |
| 改名與重開 | 將 `lane13_s2_ready` 改為 `lane13_parser_credit`. 重開後只有兩個接腳的連接值改變. Top RTL 只改到線名宣告和這兩個接腳. |
| Verilog 編譯 | 將匯出的 Top 與 8 個內建子模組交給 Icarus Verilog, 使用 `-g2012 -s nic_14lane`. 原始與改名重開兩版均編譯成功. |

兩份 HTML 的 SHA-256 為 `6aefa2c01f3966c1de3d6ddb098994872a635dfdd742019e469d4a212b457692`. 公開建置使用通用 `StreamBuffer` 重設範例, 因此與早期 r149 離線版的雜湊不同.

## 執行環境與限制

Windows 使用 Node.js 24.22.3 執行 163 項測試, 161 項通過. 兩項 Linux 交付測試受限於本機的 Python 3 執行入口和 Windows 路徑格式. 完整驗證仍由 [Linux 上的 GitHub Actions](https://github.com/xinyu0416/WrapItfUp/actions/workflows/pages.yml) 執行. 兩項測試都保留在測試套件內.

完整圖仍可能有重疊和交叉. 搜尋及核對單一 net 建議使用接線表或架構總覽. 本次沒有執行 RTL 模擬, 等價驗證, 外部 gen_top / gen_empty, ASIC / FPGA 工具鏈或 Visio VBS.

## English summary

The site and offline builds are identical. Chrome was tested offline with the first-wire exercise and the 86-instance synthetic design. The large-project regression checks both signal directions, saved connections and exported Verilog after a rename. Icarus Verilog compiled both versions. No simulation or equivalence results are claimed. Two Linux-specific tests require the Linux workflow for confirmation. See [the public test suite](../tests/) for the fixtures and assertions.
