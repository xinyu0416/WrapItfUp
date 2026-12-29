# WrapItfUp

**r176.2** · MCP `0.176.2` · [線上網站 / Website](https://xinyu0416.github.io/WrapItfUp/) · [離線版 / Offline](#offline) · [English](#english) · [MCP](mcp/README.md) · [驗證 / Verification](docs/VERIFICATION-r176.2.md) · [版本紀錄 / Changes](RELEASE_NOTES.md)

WrapItfUp 讓硬體工程師繪製模組架構圖、核對接腳、整理 Top 接線, 並匯出簡報圖片、Visio 圖面與 RTL. 工程在本機處理. 網站和離線 HTML 使用同一份程式, 無需帳號或上傳設計.

## 繁體中文

### 從空白畫布開始

首頁或專案選單可以開啟 7 個方塊的 SoC 範例. 按「用這個範例開始」才會將目前內容存成個人草稿. 舊圖留在最近草稿. 兩個方塊的練習範本在「說明 → 更多說明」. 從練習開啟自己的工程、匯入自己的 RTL、開新圖或還原最近草稿, 都會回到一般暫存流程. 「填入練習 RTL」會留在練習中.

1. 雙擊畫布空白處或按左側 **方塊 B**, 輸入 `CPU Core` 後按 Enter. 再新增 `DDR Controller`.
2. 移到 CPU 方塊, 從左右任一圓點拖到 DDR. 也可按 **A** 依序點選 CPU 和 DDR. 接著輸入 `AXI 128`, 在下方核對 `AXI · 128b` 後按 Enter.
3. 按 **S** 選取、拖曳方塊. 雙擊名稱或按 **F2** 改名. **Enter** 開啟詳細資料. 按 Esc 取消, Ctrl+Z 復原.
4. 從 **匯出** 選擇 **複製圖片** 或下載 PNG、SVG 或 Visio. 按 **儲存** 下載可再次編輯的 `.wiu.json`.

### 從既有工程開始

| 工作 | 操作 |
| --- | --- |
| 載入專案 | 從 **專案** 載入 v1、v2 工程或找回最近草稿. 更換瀏覽器之前先另存檔案. |
| 匯入 Verilog | 左側 **匯入 RTL**. 完整結構可還原 Top. 部分可讀的設計可用唯讀圖檢視, 不能當完整 RTL 匯出. |
| 檢查架構 | 在 **架構** 切換主要路徑和全部. 按 Ctrl+F 搜尋方塊、線名或接腳, 按 Enter 定位. 點線後按 Enter 查端點, 右鍵方塊進入內部. 雙擊方塊標題可改圖上名稱. |
| 接線 | 在 **表格** 編輯線名或運算式. 多埠並排可選範圍、複製、貼上預覽. 在可編輯格使用 F2, Enter 往右, Tab 往下. |
| 匯出 RTL | 先把草圖轉成正式接線, 執行接線檢查. **匯出 → 更多格式**提供多階層 Visio、VBS、org、Empty 與 Linux 工作包. |

**交付前請核對位寬.** 正式線依接腳顯示實際位寬. 舊標示與 RTL 不符時會同時列出兩者, 可選「改用 RTL 位寬」. 圖上別名與箭頭不會修改 RTL. 詳見[驗證與限制](docs/VERIFICATION-r176.2.md).

[工作區操作](docs/WORKSPACE.md) · [設計規範](DESIGN.md) · [公開範例](examples/) · [接線與匯出工具](mcp/README.md)

## English

Draw and review a hardware block diagram, check interfaces and generate Verilog locally. Add two blocks and drag from the circle at either edge of the source to the destination. Alternatively, press **A** and click both blocks. Enter `AXI 128b` and press Enter. Press **S** to select or move blocks, **D** to rename, and Esc to cancel. Save a `.wiu.json` workbook to keep an editable copy.

Use **Architecture**, **Groups**, **Pins** or **Table** to keep the same block selected. Press **Enter** for details, **F2** to rename, and **Esc** to close the inspector. Use **Import RTL** for an existing Top. A partial reconstruction is read-only and cannot produce complete RTL. Sketch wires can appear in images before pins exist. Complete their pins and check the connections before exporting RTL. The current drawing can be copied or exported as PNG, SVG or editable Visio. Some advanced dialogs retain Chinese labels.

Physical wire widths follow the RTL. If a saved label differs, the drawing shows both values. Renaming one boundary branch or changing its arrows leaves the other branch intact. See [verification and limits](docs/VERIFICATION-r176.2.md).

Practice stays separate from your work. Opening your own project, importing your RTL, starting a new drawing or restoring a recent draft exits practice and resumes autosave. Choose **Use practice RTL** to stay in the lesson.

## Offline

下載單一 HTML 即可使用. 完整專案 ZIP 解壓後可開啟 `preview/WrapItfUp-r176.2-offline.html`. 不需要上傳 RTL 或安裝套件.

Open the standalone HTML or use `preview/WrapItfUp-r176.2-offline.html` directly. Double-click the canvas to add a block. Use Ctrl+F and Enter to locate a block, wire or pin. Enter `axi_m 64` for a 64-bit wire or enter a literal label in the inspector. Review opens the issue list before navigation. Table exports use the architecture drawing.

r176.2 單檔 SHA-256 / Offline SHA-256

```text
aa93f5cea09beb21a5b362c3eebbb9bd23ca1a615f33981f8355c108865da98c
```

## Build

建置使用 Node.js 22.12 以上及 npm, 無第三方 npm 套件依賴. 完整 489 項測試需在有 Bash、Python 3 的 Linux 環境執行. 只需要離線版時, 在原始碼目錄執行 `npm run build:offline` 即可.

Use Linux with Bash and Python 3 for the full 489 checks. Rebuild with Node.js 22.12+ and npm from the extracted project directory. To build just the offline editor, run `npm run build:offline`.

```sh
npm run release:check
```

| Command | Result / 用途 |
| --- | --- |
| `npm run dev` | Serve the source at [localhost](http://127.0.0.1:4173/) / 本機開發 |
| `npm test` | Run the included regression tests / 回歸測試 |
| `npm run build` | Build `dist/index.html` / 網站版本 |
| `npm run audit:dist` | Check the generated page for external resources and restricted assets / 公開版檢查 |
| `npm run build:offline` | Build `preview/WrapItfUp-r176.2-offline.html` / 單檔離線版 |
| `npm run preview` | Serve the built site / 預覽網站 |

網站與離線版共用同一份原始碼和建置流程. `dist/index.html` and `preview/WrapItfUp-r176.2-offline.html` are built from the same source and work without a CDN.

## 專案內容 / Package

- [index.html](index.html) + [src/](src/) — editor sources
- [tests/](tests/) + [tools/](tools/) — full regression suite and build tools
- [docs/WORKSPACE.md](docs/WORKSPACE.md) — 工作區操作 / workspace guide
- [docs/VERIFICATION-r176.2.md](docs/VERIFICATION-r176.2.md) — current coverage and limits
- [mcp/README.md](mcp/README.md) — local MCP setup, client configuration and examples

## 使用聲明 / Terms

[LICENSE.txt](LICENSE.txt) · Copyright © 2026 XINYU0416

未經書面許可，不得複製、改名、重新散布或部署本專案。使用者畫的圖與匯出的檔案屬於使用者。

No copying, rebranding, redistribution, or deployment without written permission. You own the diagrams you create and the files you export.
