# WrapItfUp

**Public r152** · [線上穩定版 / Live app](https://xinyu0416.github.io/WrapItfUp/) · [繁體中文](#繁體中文) · [English](#english) · [建置與離線版 / Build](#build) · [版本紀錄](RELEASE_NOTES.md) · [r152 操作與驗證](docs/VERIFICATION-r152.md) · [多層設計規劃](docs/HIERARCHY-PLAN.md)

WrapItfUp 讓你在瀏覽器定義模組介面, 組裝 Top, 追蹤 Driver / Load, 並匯出 RTL 和圖面. 可直接開啟網站或使用單一離線 HTML.

Design Verilog interfaces, connect module instances, trace nets and export RTL or diagrams. The editor runs locally in your browser.

## 繁體中文

### 逐層編輯 Block

從首頁的 **四埠子圖練習** 開始. 點左側 **p2 → u_ctrl → u_slot**. 上方顯示實例路徑, 點任一層可返回. 在「接線表」修改 `u_select.a` 後按 Enter, 先確認四條共用路徑. 按「關閉」會放棄本次改線.

- 自己的設計可從畫布選取實例, 按「進入內部」, 或在該方塊標題有焦點時按 Enter. 沒有子圖時可沿用接腳建立. 匯入 RTL 的結構副本只複製介面與參數, 不複製行為.
- 在任一層儲存會下載整份工程. 單層維持 v1, 建立子圖後改存 v2, 請用 r152 或後續相容版本開啟.
- 「匯出」會核對各條路徑, 結構錯誤可回到所在層. 完整 RTL ZIP 依相依順序附上 `files.f`. 黑盒只附介面骨架. 原有單層工程保留原匯出流程.

### 多埠並排

工程有同一模組的多個實例時, 在 **接線表 → 多埠並排** 切換. 點選模組和已定義的群組. 點列名選取一整列, 點左上角選取畫面中的所有接腳和實例. 接腳按介面順序排列, 實例按工程順序排列.

- 從 Excel 貼上時先點左上角第一格. 空白保留原值, `NC` 代表刻意不接, `UNSET` 清除設定. 試算表不含標題列與接腳欄.
- 拖曳或按 Shift 選取範圍. 「向右填滿」逐列複製最左欄. 「編號 +1」從最左欄依欄位順序遞增, 多段數字要先選哪一段. 支援單純線名. 切片和運算式可直接貼上.
- 批次操作只列有改變的接腳, 核對原值和新值後再套用. 篩選預覽不會縮小套用範圍. 一次 Ctrl+Z 可復原整批. 雙擊或 F2 編輯單格, Enter 往右, Tab 往下, Esc 取消, Ctrl+F 搜尋.
- 先確認最左欄和埠序. 同位寬訊號可以有多種合理接法, 編號填滿不判定設計意圖.

### 從系統追到位元

1. 開啟離線版, 選 **探索 Atlas SoC**. 這是 128 顆實例的通用接線練習. 系統圖以 Fabric 為中心, 每條線將兩組間的連線合併. 點線查看介面, 點方塊切換中心.
2. 選 **Compute ↔ Fabric** 的 `AXI · core0`, 按 AW, 點 `core0_awready`. 確認訊號由 hub 送回 core, 再按 **定位接線表** 查看實際接腳. 也可以直接在系統搜尋欄輸入線名並按 Enter.
3. 搜尋 `burst_limit`. 右側位元對照會顯示它接到 `config_word[13:6]`. 點其他分支即可切換.
4. 在 **階層圖** 選分組方式, 或用 **批次分組** 篩選實例後一次寫入功能路徑、角色、時脈域或 APR 分區. 路徑用 / 分隔. 各維度獨立, 儲存在 .wiu.json. 所有圖面設定都能與原有 Top 接線並用.
5. 從首頁另開 **四層 RTL 範例**, 展開具名例化並搜尋 `u_mix`. 點 `xor_nibble` 查看其模組. Atlas 僅提供子模組介面, 這個小範例另附完整 RTL.

介面分類依接腳名稱和訊號方向推測. 命名建議、時脈標記、排版及分區不會改寫 RTL 階層. 在實際交付前請另外核對時脈跨域與協定行為.

### 從一條線開始

1. 在[首頁](https://xinyu0416.github.io/WrapItfUp/)選 **試接一條線**, 點選 `tx_inst.data` 和 `rx_inst.data`. 兩端都是 32 bit. 練習完成後可回到原本的草稿.
2. 要建立自己的專案, 選 **建立設計** 或 **匯入 RTL**. 匯入時可指定各模組要放幾個實例, 也能只保留模組定義. 同名時脈可先比較共用或分開接線的結果.
3. 到 Top 檢查接線. 分別確認錯誤, 待接項目與提醒, 再匯出所需的檔案.
4. 用 **Ctrl+S** 或 **⌘S** 下載 `.wiu.json`. 這份檔案保留設計與工作區, 可從 **開啟專案或圖檔** 繼續編輯. 換電腦或清除網站資料前請先備份.

### 在 86 顆實例中追一條反向 ready

選 **大型範例 · 86 顆實例** 開啟 `nic_14lane`. 這個通用範例有 8 個模組定義, 86 顆實例, 3,619 筆接腳連接及 1,704 條 net.

1. 在 **群組圖** 找到第 13 路的 parse 和 classify. 兩者之間的 17 條 net 包含正向資料和反向 ready.
2. 到 **接線表** 的搜尋欄輸入 `lane13_s2_ready`. 應只剩兩筆. 從下表可以看出, 下游的 classify 會通知上游的 parse 是否能繼續送資料.

| Net | Driver | Load |
| --- | --- | --- |
| `lane13_s2_valid` | `rx_parse_inst_13.out_valid` | `rx_classify_inst_13.in_valid` |
| `lane13_s2_ready` | `rx_classify_inst_13.in_ready` | `rx_parse_inst_13.out_ready` |

3. 要核對局部接線, 在總覽選取目標 net 並按 **只看兩端**. 用 **顯示全部** 返回整體範圍. 未分組的訊號也會出現在總覽中.

大型接線表只顯示視窗附近與編輯中的列. 請用表格的搜尋欄查完整專案. 瀏覽器的頁內搜尋只能看到目前載入的文字. 完整圖仍可能有密集交叉, 建議先從群組圖縮小範圍.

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

Choose **四埠子圖練習** to explore four shared port paths. Navigate p2 → u_ctrl → u_slot and edit the existing wiring sheet. Shared electrical changes list affected paths before approval. Save from any level to download the whole design. Single-level files stay at schema v1. Workbooks with structural bodies use v2. Export validates each reachable path and emits one file per generated definition, plus a compilation list. External behavioral RTL is never inferred from the port list.

In the connection table, **多埠並排** places repeated instances in columns. Select a named group, click the corner to select visible cells, or use Shift for a rectangle. Paste tab-separated expressions without headers. Blank cells stay unchanged. Use NC for an intentional open and UNSET for unconfigured pins. Preview the proposed writes before applying a batch. Ctrl+Z undoes the whole batch. Numbering follows column order from the leftmost cell. Check the selected numeric field and the instance order first.

### Explore a system

Open **探索 Atlas SoC** to explore five subsystems with 128 instances. Follow a group connection to an interface and channel. Search for `core0_awready` to trace the return path, or `burst_limit` to inspect the packed input. **四層 RTL 範例** is a separate working four-level Verilog design. Functional paths, clock labels, layout roles, APR tags and notes are workbook annotations. Protocol grouping uses naming heuristics. The structural scanner intentionally reports limits for unsupported constructs.

### Start a design

Open [WrapItfUp](https://xinyu0416.github.io/WrapItfUp/) and choose **試接一條線** to wire the two 32-bit data ports, or **開啟完整範本** for a connected example. To start your own design, choose **建立設計** or **匯入 RTL**. Import module definitions alone or set the instance count for each module. Review shared clocks before applying the import.

Use the Top views to edit connections and check errors, open pins and warnings. Save a `.wiu.json` workbook with Ctrl+S or ⌘S to preserve the design and workspace. A standalone Top Verilog export omits the editor state.

### Trace a reverse signal

Choose **大型範例 · 86 顆實例**. In **接線表**, search for `lane13_s2_ready` using the table search box. Exactly two of the 3,619 bindings should match. The classifier drives `in_ready` back to the parser's `out_ready`, opposite to the valid signal. The architecture overview (**群組圖**) groups links between instances and includes ungrouped pins. Choose **只看兩端** to focus on the endpoints and **顯示全部** to restore the full scope.

The table renders a window of rows. Its own search and bulk selection use the entire filtered result. For a dense project, trace a pair in the overview before opening the full drawing.

### Export and verify

Select a wire and press F2 to rename the net. Double-click a branch to add a diagram label. Save the workbook before exporting Verilog, Empty stubs, org / output.cfg, a Linux package, or Visio VBS. On Linux, run the receiver, paste the batches and use `CHECK` to confirm file counts and hashes. Run generation, compilation and simulation separately. The [r150 checks](docs/VERIFICATION-r150.md) document their scope.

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
| `npm run build:offline` | Build `preview/WrapItfUp-r152-offline.html` / 單檔離線版 |
| `npm run preview` | Serve the built site / 預覽網站 |

**離線使用** 直接開啟 `WrapItfUp-r152-offline.html`. GitHub 的 **Code → Download ZIP** 下載的是原始碼, 線上版本號請見頁面左上角.

**Offline use** Open `WrapItfUp-r152-offline.html` directly. Both builds use the same bundler and work without a CDN.

## Repository / 專案結構

| Path | Purpose |
| --- | --- |
| [index.html](index.html), [src](src/) | Source entry point, JavaScript and CSS / 入口, 程式與樣式 |
| [examples](examples/) | Public workbooks and RTL / 範例 |
| [tests](tests/), [tools](tools/) | Regression fixtures, build, audit and delivery / 測試與建置工具 |
| [docs](docs/), [release notes](RELEASE_NOTES.md) | Architecture, version history and verification / 架構與版本紀錄 |
| [Pages workflow](.github/workflows/pages.yml) | Pull requests run checks. Successful pushes to `main` deploy `dist/`. |

Keep generated `dist/` and `preview/` files out of commits. When reporting an issue, include your version, browser, steps, expected result and a minimal public example. 請勿在公開 issue 貼上私有 RTL, 憑證, 內部路徑或截圖.
