# WrapItfUp r176.2 工作區 / Workspace

- 範例使用獨立畫布. 要保留修改, 在範例提示列選「用這個範例開始」. 選「離開範例」會回到原圖. 開啟、匯入 RTL、開新圖或還原最近草稿時會回到正常暫存流程.
- 「說明」的三個練習和兩方塊範本也適用上面的規則. 匯入課程中按「填入練習 RTL」保留步驟提示, 使用自己的檔案或貼上自己的 RTL 則會離開練習. 可檢查右上角是否已回到「儲存」.
- 滑到方塊上, 從左右任一圓點拖到另一個方塊. 目的方塊亮起後放開, 輸入線名和位寬, 按 Enter. 放在空白處或按 Esc 可取消. 直接拖方塊仍可移動. 原有的 A 鍵連線方式保留.
- Ctrl+F 定位超寬方塊時, 會讓名稱保持可見.
- Explore an example on a separate canvas. Choose Use this example to save a personal draft. Drag a side handle onto the highlighted destination or press A and click both ends. Drop on empty space to cancel.

1. 畫圖後用 S 選取兩個方塊, 右鍵「加外框」, 輸入名稱並按 Enter. 拖曳框的空白處即可移動整組. 選中外框按 Delete 只會移除框.
2. 在線上按右鍵可反轉或切換雙向箭頭. 選「詳細」後可改顯示名稱和草圖線位寬. 草圖以實線輸出, 圖片不顯示接腳進度.
3. 上方「草圖待接」先開右側清單, 點一條線才到表格補位寬與接腳. 切回「圖」仍可見控制線. 正式線的圖面修改不改電氣方向或位寬.

Press S and select at least two blocks. Right-click, choose Add frame and type a title. Drag a frame to move its members. Delete removes the selected frame only. Right-click a wire to reverse it or toggle arrows at both ends. Presentation arrows do not create RTL inout ports. Sketches draw as solid lines. Complete their pins in the table before exporting RTL.

## 四個檢視

- 頂部可直接切換架構、分組、接腳和表格. 左側用於畫圖、匯入和排列, 右下角調整縮放. 點「顯示」切圖層.
- 單擊顯示物件動作, 按詳細或 Enter 開啟右欄. 面板只在 × 或 Esc 時關閉. 雙擊或 F2 改名. 有內部時可進入, 點上方路徑返回.
- 專案 → 設定可查來源、參數、Defines、具名組態、org、操作紀錄和 MCP. Ctrl+K 也能找功能.

- Ctrl+F 找方塊、線和接腳. Enter 跳到下一筆, Shift+Enter 回上一筆, Esc 關閉搜尋. 未做編輯時會恢復原來的圖層、縮放及位置.
- 畫線或編輯草圖表時, `axi_m 64`、`axi_m 64b` 、`axi_m [63:0]` 和 `axi_m[63:0]` 都是 64 位元. 若尾數要算在線名內, 請在右側線名欄輸入. 快速接線依序填來源、線名、目的和位寬, 例如 `cpu axi_m ram 64`.
- 在表格選匯出 PNG、SVG 或 Visio 可直接取得架構圖. 接線檢查在頂列右方.

[使用聲明 / Terms of use](../LICENSE.txt) · 2026 XINYU0416. 畫面右下方及「說明 → 更多說明」可查看. The notice applies to the project and is excluded from your diagrams and RTL.

- 雙擊畫布空白處或用「方塊 B」新增後直接打字, 按 Enter. 雙擊改圖上名稱, 右側看 RTL 名稱. 按 A 依序點兩個方塊, 輸入 AXI4 Stream 128b 後按 Enter. 不輸入也能畫一條無名草圖線.
- 按 S 選取. 用 Shift / Ctrl 加選或在空白處框選. Delete / Backspace 刪除, Ctrl+Z 復原. 新增方塊就固定位置, 按自動排列才重排.
- 雙擊圖內標題可直接修改圖名. 未填線寬時只顯示名稱. 點上方檢查再點問題項目, 在表內補位寬並選取要補接腳的草圖線, 一次完成, 可整批復原.
- 「匯出 → Visio」直接下載目前圖面的 .vsdx. 「更多格式」可選全部階層或舊版 VBS.
- 右鍵進入內部, 點圖框或開啟方塊詳細資料可改接腳. 上方「表格」切換接線方式. 「說明」提供三個隔離練習.
- 同一瀏覽器自動還原草稿. 「專案 → 最近草稿」找回先前版本. 仍請用「儲存」保留可搬移的 .wiu.json 檔.
- 修改前先備份舊檔. 只開發原始碼時請使用本機 HTTP, 直接離線使用請開啟建置或下載的單檔 HTML.

- 滑鼠雙擊方塊標題改圖上名稱, 右鍵使用可用的階層命令. 雙擊草圖線的位寬只修改位寬.
- 在表格點位寬、方向和狀態只會選取. 請在可編輯的線名欄編輯, 或選取單格後按 F2.
- 正式線的位寬由接腳決定. 若舊標示與 RTL 不同, 可以選擇「改用 RTL 位寬」. 詳見[驗證與限制](VERIFICATION-r176.2.md).
- [English quick start](../README.md#english) · [r160 guide](https://github.com/xinyu0416/WrapItfUp/blob/2211c33f55044820e23166af5df8d5d5adb409a9/docs/WORKSPACE.md)
