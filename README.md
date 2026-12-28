# WrapItfUp

**r175.6** · MCP `0.175.6` · [開啟網站 / Live app](https://xinyu0416.github.io/WrapItfUp/) · [離線版 / Offline](#offline) · [English](#english) · [MCP](mcp/README.md) · [驗證 / Verification](docs/VERIFICATION-r175.6.md) · [版本紀錄 / Changes](RELEASE_NOTES.md)

WrapItfUp 讓硬體工程師繪製模組架構圖、核對接腳、整理 Top 接線, 並匯出簡報圖片、Visio 圖面與 RTL. 工程在本機處理. 網站和離線 HTML 使用同一份程式, 無需帳號或上傳設計.

## 繁體中文

### 從空白畫布開始

1. 按左下角 **＋方塊**, 輸入 `CPU Core` 後按 Enter. 再新增 `DDR Controller`.
2. 按 **A** 進入連線模式, 先點 CPU 再點 DDR, 輸入 `AXI 128b` 並按 Enter.
3. 按 **S** 選取、拖曳方塊. 雙擊名稱或按 **D** 改字. 按 Esc 取消, Ctrl+Z 復原.
4. 按 **複製圖片** 或從 **匯出** 選擇 PNG、SVG 或 Visio. 按 **儲存** 下載可再次編輯的 `.wiu.json`.

### 從既有工程開始

| 工作 | 操作 |
| --- | --- |
| 載入專案 | 從 **專案** 載入 v1、v2 工程或找回最近草稿. 更換瀏覽器之前先另存檔案. |
| 匯入 Verilog | 左下角 **匯入 RTL**. 完整結構可還原 Top. 部分可讀的設計可用唯讀圖檢視, 不能當完整 RTL 匯出. |
| 檢查架構 | 在 **圖** 切換主要路徑和全部. 點線查端點, 右鍵方塊進入內部. 雙擊方塊標題可改圖上名稱. |
| 接線 | 在 **表** 編輯線名或運算式. 多埠並排可選範圍、複製、貼上預覽. 在可編輯格使用 F2, Enter 往右, Tab 往下. |
| 匯出 RTL | 先補上草圖線的接腳, 執行接線檢查. 進階選單提供多階層 Visio、VBS、org、Empty 與 Linux 工作包. |

**交付前請核對位寬.** 正式線依接腳顯示實際位寬. 舊標示與 RTL 不符時會同時列出兩者, 可選「改用 RTL 位寬」. 圖上別名與箭頭不會修改 RTL. 詳見[驗證與限制](docs/VERIFICATION-r175.6.md).

[工作區操作](docs/WORKSPACE.md) · [設計規範](DESIGN.md) · [公開範例](examples/) · [接線與匯出工具](mcp/README.md)

## English

Draw and review a hardware block diagram, check interfaces and generate Verilog locally. Add two blocks, press **A**, click the source and destination, enter `AXI 128b` and press Enter. Press **S** to select or move blocks, **D** to rename, and Esc to cancel. Save a `.wiu.json` workbook to keep an editable copy.

Use **Import RTL** for an existing Top. A partial reconstruction is read-only and cannot produce complete RTL. Sketch wires can appear in images before pins exist. Complete their pins and check the connections before exporting RTL. The current drawing can be copied or exported as PNG, SVG or editable Visio. Some advanced dialogs retain Chinese labels.

Physical wire widths follow the RTL. If a saved label differs, the drawing shows both values. Renaming one boundary branch or changing its arrows leaves the other branch intact. See [verification and limits](docs/VERIFICATION-r175.6.md).

## Offline

在 [GitHub Actions](https://github.com/xinyu0416/WrapItfUp/actions/workflows/pages.yml?query=branch%3Amain) 開啟成功的 r175.6 主分支執行紀錄, 在 **Artifacts** 下載 `WrapItfUp-r175.6-offline`. 解壓縮後直接開啟 `WrapItfUp-r175.6-offline.html`. 若成品已過期, 可用下方指令從原始碼重建.

Open a successful r175.6 run on `main` in [GitHub Actions](https://github.com/xinyu0416/WrapItfUp/actions/workflows/pages.yml?query=branch%3Amain), download the offline artifact and unzip it. Open the single HTML file locally. To rebuild from the source ZIP, run `npm run build:offline`.

r175.6 單檔 SHA-256 / Offline SHA-256

```text
64391dc18dc503fbf3be146baef42ae4e47853248b6beff7e087bc37aff74891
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
| `npm run build:offline` | Build `preview/WrapItfUp-r175.6-offline.html` / 單檔離線版 |
| `npm run preview` | Serve the built site / 預覽網站 |

網站與離線版共用同一份原始碼和建置流程. `dist/index.html` and `preview/WrapItfUp-r175.6-offline.html` are built from the same source and work without a CDN.

## 專案內容 / Package

- [index.html](index.html) + [src/](src/) — editor sources
- [tests/](tests/) + [tools/](tools/) — full regression suite and build tools
- [docs/WORKSPACE.md](docs/WORKSPACE.md) — 工作區操作 / workspace guide
- [docs/VERIFICATION-r175.6.md](docs/VERIFICATION-r175.6.md) — current coverage and limits
- [mcp/README.md](mcp/README.md) — local MCP setup, client configuration and examples

## 使用聲明 / Terms

[LICENSE.txt](LICENSE.txt) · Copyright © 2026 XINYU0416

未經書面許可，不得複製、改名、重新散布或部署本專案。使用者畫的圖與匯出的檔案屬於使用者。

No copying, rebranding, redistribution, or deployment without written permission. You own the diagrams you create and the files you export.
