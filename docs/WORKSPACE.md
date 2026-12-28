# WrapItfUp r175.6 工作區 / Workspace

1. 畫圖後用 S 選取兩個方塊, 右鍵「加外框」, 輸入名稱並按 Enter. 拖曳框的空白處即可移動整組. 選中外框按 Delete 只會移除框.
2. 在線上按右鍵可反轉或切換雙向箭頭. 右側可改顯示名稱和草圖線位寬. 草圖以實線輸出, 圖片不顯示接腳進度.
3. 上方「草圖待接」可開表格補位寬與接腳. 切回「圖」仍可見控制線. 正式線的圖面修改不改電氣方向或位寬.

Press S and select at least two blocks. Right-click, choose Add frame and type a title. Drag a frame to move its members. Delete removes the selected frame only. Right-click a wire to reverse it or toggle arrows at both ends. Presentation arrows do not create RTL inout ports. Sketches draw as solid lines. Complete their pins in the table before exporting RTL.

## 圖與表

[使用聲明 / Terms of use](../LICENSE.txt) · 2026 XINYU0416. 畫面右下方及「說明 → 更多說明」可查看. The notice applies to the project and is excluded from your diagrams and RTL.

- 新增方塊直接打字, 按 Enter. 雙擊改圖上名稱, 右側看 RTL 名稱. 按 A 依序點兩個方塊, 輸入 AXI4 Stream 128b 後按 Enter. 不輸入也能畫一條無名草圖線.
- 按 S 選取. 用 Shift / Ctrl 加選或在空白處框選. Delete / Backspace 刪除, Ctrl+Z 復原. 新增方塊就固定位置, 按自動排列才重排.
- 雙擊圖內標題可直接修改圖名. 未填線寬時只顯示名稱. 點上方待接提示, 在表內補位寬並選取要補接腳的草圖線, 一次完成, 可整批復原.
- 「匯出 → Visio」直接下載目前圖面的 .vsdx. 「進階」可選全部階層或舊版 VBS.
- 右鍵進入內部, 點圖框或方塊可改接腳. 左側「表」切換接線方式. 「說明」提供三個隔離練習.
- 同一瀏覽器自動還原草稿. 「專案 → 最近草稿」找回先前版本. 仍請用「儲存」保留可搬移的 .wiu.json 檔.
- 修改前先備份舊檔. 只開發原始碼時請使用本機 HTTP, 直接離線使用請開啟建置或下載的單檔 HTML.

- 滑鼠雙擊方塊標題改圖上名稱, 右鍵使用可用的階層命令. 雙擊草圖線的位寬只修改位寬.
- 在接線表點位寬、方向和狀態只會選取. 請在可編輯的線名欄編輯, 或選取單格後按 F2.
- 正式線的位寬由接腳決定. 若舊標示與 RTL 不同, 可以選擇「改用 RTL 位寬」. 詳見[驗證與限制](VERIFICATION-r175.6.md).
- [English quick start](../README.md#english) · [r160 guide](https://github.com/xinyu0416/WrapItfUp/blob/2211c33f55044820e23166af5df8d5d5adb409a9/docs/WORKSPACE.md)
