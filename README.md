# WrapItfUp

**Public r149** · [開啟網站 / Open app](https://xinyu0416.github.io/WrapItfUp/) · [繁體中文](#繁體中文) · [English](#english) · [建置與離線版 / Build](#build) · [版本紀錄](RELEASE_NOTES.md) · [r149 驗證](docs/VERIFICATION-r149.md)

WrapItfUp 讓你在瀏覽器定義模組介面, 組裝 Top, 追蹤 Driver / Load, 並匯出 RTL 和圖面. 可直接開啟網站或使用單一離線 HTML.

Design Verilog interfaces, connect module instances, trace nets and export RTL or diagrams. The editor runs locally in your browser.

## 繁體中文

### 從一條線開始

1. 在[首頁](https://xinyu0416.github.io/WrapItfUp/)選 **試接一條線**, 點選 `tx_inst.data` 和 `rx_inst.data`. 兩端都是 32 bit. 練習完成後可回到原本的草稿.
2. 要建立自己的專案, 選 **建立設計** 或 **匯入 RTL**. 匯入時可指定各模組要放幾個實例, 也能只保留模組定義. 同名時脈可先比較共用或分開接線的結果.
3. 到 Top 檢查接線. 分別確認錯誤, 待接項目與提醒, 再匯出所需的檔案.
4. 用 **Ctrl+S** 或 **⌘S** 下載 `.wiu.json`. 這份檔案保留設計與工作區, 可從 **開啟專案或圖檔** 繼續編輯. 換電腦或清除網站資料前請先備份.

### 在 86 顆實例中追一條反向 ready

選 **大型範例 · 86 顆實例** 開啟 `nic_14lane`. 這個通用範例有 8 個模組定義, 86 顆實例, 3,619 筆接腳連接及 1,704 條 net.

1. 在 **架構總覽** 找到第 13 路的 parse 和 classify. 兩者之間的 17 條 net 包含正向資料和反向 ready.
2. 到 **接線表** 的搜尋欄輸入 `lane13_s2_ready`. 應只剩兩筆. 從下表可以看出, 下游的 classify 會通知上游的 parse 是否能繼續送資料.

| Net | Driver | Load |
| --- | --- | --- |
| `lane13_s2_valid` | `rx_parse_inst_13.out_valid` | `rx_classify_inst_13.in_valid` |
| `lane13_s2_ready` | `rx_classify_inst_13.in_ready` | `rx_parse_inst_13.out_ready` |

3. 要核對局部接線, 在總覽選取目標 net 並按 **只看兩端**. 用 **顯示全部** 返回整體範圍. 未分組的訊號也會出現在總覽中.

大型接線表只顯示視窗附近與編輯中的列. 請用表格的搜尋欄查完整專案. 瀏覽器的頁內搜尋只能看到目前載入的文字. 完整圖仍可能有密集交叉, 建議先從架構總覽縮小範圍.

### 編輯與匯出

| 工作 | 操作 |
| --- | --- |
| 變更接腳 | 圖上點名稱, 位寬或註解即可編輯. Esc 取消. 點方波圖示可切換 Clock 標記. |
| 訊號交換 | 複製完整接腳或訊號列, 貼到 WaveASecond. [剪貼簿格式](docs/SIGNAL-CLIPBOARD.md) |
| 追線與改名 | 在完整圖選線查看 Driver 和 Load. F2 改 RTL 線名. 雙擊線段可加圖面標籤. |
| 調整配置 | 個別實例可設為水平長條. [多通道範例](examples/ControlBar.wiu.json) |
| 復原與重做 | Ctrl / ⌘ + Z 復原, Ctrl / ⌘ + Shift + Z 重做. 在文字欄位內優先處理文字操作. |
| 交付 | 可選 Top Verilog, Empty / stub, `.v.org`, `.output.cfg`, Linux 工作包或 Visio VBS. 圖面可匯出 SVG / PNG. |

交付到 Linux 時, 依序執行 `bash`, 接收器, 資料批次及 `CHECK`. 貼回接收端紀錄核對檔案數與 SHA-256. 匯入與匯出 `.v.org` 時保留 `// realtek` 指令前綴. 外部 gen_top / gen_empty 工具由使用者提供. 生成, 編譯, 模擬與等價驗證須分別核對結果. VBS 需在 Windows / Visio 環境執行.

## English

### Start a design

Open [WrapItfUp](https://xinyu0416.github.io/WrapItfUp/) and choose **試接一條線** to wire the two 32-bit data ports, or **開啟完整範本** for a connected example. To start your own design, choose **建立設計** or **匯入 RTL**. Import module definitions alone or set the instance count for each module. Review shared clocks before applying the import.

Use the Top views to edit connections and check errors, open pins and warnings. Save a `.wiu.json` workbook with Ctrl+S or ⌘S to preserve the design and workspace. A standalone Top Verilog export omits the editor state.

### Trace a reverse signal

Choose **大型範例 · 86 顆實例**. In **接線表**, search for `lane13_s2_ready` using the table search box. Exactly two of the 3,619 bindings should match. The classifier drives `in_ready` back to the parser's `out_ready`, opposite to the valid signal. The architecture overview (**架構總覽**) groups links between instances and includes ungrouped pins. Choose **只看兩端** to focus on the endpoints and **顯示全部** to restore the full scope.

The table renders a window of rows. Its own search and bulk selection use the entire filtered result. For a dense project, trace a pair in the overview before opening the full drawing.

### Export and verify

Select a wire and press F2 to rename the net. Double-click a branch to add a diagram label. Save the workbook before exporting Verilog, Empty stubs, org / output.cfg, a Linux package, or Visio VBS. On Linux, run the receiver, paste the batches and use `CHECK` to confirm file counts and hashes. Run generation, compilation and simulation separately. The [r149 checks](docs/VERIFICATION-r149.md) document their scope.

### Public edition / 公開版

設計資料在瀏覽器處理. 本專案包含通用範例和公開測試, 不包含內部專案, 私有工具, 手冊或專用 stencil.

The application has no design-upload service or analytics. The hosting provider receives ordinary page requests. The `.v.org` importer and exporter retain the `// realtek` directive prefix for compatibility. External generation tools and Visio must be supplied separately. See [public edition boundaries](docs/PUBLIC-EDITION.md).

## Build

使用 Node.js 22.12 以上及 npm. 專案沒有第三方 npm 相依套件. 完整測試另需 Linux, Bash 及 Python 3. Windows 可在 WSL 執行完整測試.

Use Node.js 22.12 or later and npm. The full test suite uses Bash and Python 3 on Linux. Run the following commands from the repository root.

```sh
npm ci
npm run release:check
```

| Command | Result / 用途 |
| --- | --- |
| `npm run dev` | Serve the source at [localhost](http://127.0.0.1:4173/) / 本機開發 |
| `npm test` | Run the public regression suite / 回歸測試 |
| `npm run build` | Build `dist/index.html` / 網站版本 |
| `npm run audit:dist` | Check the generated page for external resources and restricted assets / 公開版檢查 |
| `npm run build:offline` | Build `preview/WrapItfUp-r149-offline.html` / 單檔離線版 |
| `npm run preview` | Serve the built site / 預覽網站 |

**離線使用** 直接開啟 `WrapItfUp-r149-offline.html`. 也可登入 GitHub, 從 [Actions](https://github.com/xinyu0416/WrapItfUp/actions/workflows/pages.yml) 成功執行的 r149 紀錄下載有效期內的同名離線成品並解壓縮. GitHub 的 **Code → Download ZIP** 下載的是整份原始碼.

**Offline use** Open the generated HTML directly or download the `WrapItfUp-r149-offline` artifact from a successful r149 workflow run while it is available. Both builds use the same bundler and work without a CDN.

## Repository / 專案結構

| Path | Purpose |
| --- | --- |
| [index.html](index.html), [src](src/) | Source entry point, JavaScript and CSS / 入口, 程式與樣式 |
| [examples](examples/) | Public workbooks and RTL / 範例 |
| [tests](tests/), [tools](tools/) | Regression fixtures, build, audit and delivery / 測試與建置工具 |
| [docs](docs/), [release notes](RELEASE_NOTES.md) | Architecture, version history and verification / 架構與版本紀錄 |
| [Pages workflow](.github/workflows/pages.yml) | Pull requests run checks. Successful pushes to `main` deploy `dist/`. |

Keep generated `dist/` and `preview/` files out of commits. When reporting an issue, include your version, browser, steps, expected result and a minimal public example. 請勿在公開 issue 貼上私有 RTL, 憑證, 內部路徑或截圖.
