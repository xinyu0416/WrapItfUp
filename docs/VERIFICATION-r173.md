# WrapItfUp r173 · 驗證與已知限制 / Verification

## 交付注意事項

- 正式線的圖面位寬可獨立於 RTL 存在. 曾將 128b 線標為 64b 後再用 MCP 修改電氣位寬到 32b, 觀察到 SVG 仍顯示 64b. 在簡報前請核對實際宣告與圖面標示.
- 編輯右側位寬欄時先按 Enter. 無效值直接按 Ctrl+S 可能下載上次有效值, 成功下載不代表欄位已套用.
- A display override may outlive an RTL width change. Confirm width edits with Enter. Saving an invalid width can download the last valid value.
- 舊版檔案不會自動修復先前輸入的錯誤. 交付前請比對可信的原始 RTL.

## 瀏覽器回歸 / Browser checks

Windows, Chrome, 1440 × 900 and 1280 × 720. Use Node.js 22.12+, Chrome and Playwright in the test environment. Build the offline HTML first. The editor itself needs no Playwright installation.

```sh
npm run build:offline
node tests/browser/workspace173.cjs
node tests/browser/table-targets.cjs
node tests/browser/inline173.cjs
node tests/browser/panelguard.cjs
```

- 瀏覽器測試涵蓋完整介面的快捷鍵、接線表及多埠並排、連續改名、草圖線寬、雙擊保護、唯讀提示與復原. 測試會核對工程資料及指定操作的預期差異.
- 另核對從空白畫布以 18 個動作建立 3 個具名方塊及 2 條線, 再儲存、重開、補上接腳並下載 RTL.
- 本機 Windows 的 Node 測試為 428/429. Linux Bash 接收測試需要 Linux 路徑. 狀態以該提交的 [GitHub Actions](https://github.com/xinyu0416/WrapItfUp/actions/workflows/pages.yml) 為準.
- Browser interaction checks run separately from the Linux build. No physical mouse timing, touch, native Visio, external gen_top or RTL simulation was verified for this revision.

## 建置 / Build

Run `npm run release:check` on Linux with Bash and Python 3. The built site and the offline HTML use the same scripts and styles. The application retains the reviewed r173 build label and the original project format.

SHA-256

```text
59de20bc7a255545ed996e73962895fe442448655646de4549332876a044fa09
```
