# WrapItfUp r175.6 · 驗證與限制 / Verification

- 網站和離線檔用 r175.6. MCP 初始化的 `serverInfo.version` 以及 npm 鎖定檔為 `0.175.6`. 日期型 `protocolVersion` 表示 MCP 協定版本.
- HTML 單檔為 `WrapItfUp-r175.6-offline.html`. 建置後 `preview/` 內的檔案與 `dist/index.html` 內容相同. SHA-256 見 [README](../README.md#offline).
- 對照基準為同版的離線候選檔. 核對線名、方向和存檔復原, 以相同工程、瀏覽器、圖層及時間比對下載檔的完整內容. 工程和含工程資料的 VBS 會保存當次時間. 不同時間另存的檔案可能因時間不同而有不同雜湊.
- Visio 驗證限於匯出和封裝. 本次未在 Microsoft Visio 專業版實測. RTL 比對限於檔案內容, 未以外部工具進行電路等價驗證.

## Reproduce

Run `npm ci` and `npm run release:check` with Node.js 22.12 or later on Linux with Bash and Python 3. For browser checks, use Chrome and Playwright in the test environment. Neither is required by the offline editor.

```sh
node tests/browser/boundary-edit.cjs preview/WrapItfUp-r175.6-offline.html
node tests/browser/rail-location.cjs preview/WrapItfUp-r175.6-offline.html
```

The web editor uses r175.6, corresponding to MCP server version 0.175.6. Compare the same project with identical export settings and clock. The saved project and pin-level VBS can contain the save time. Package checks do not verify that Microsoft Visio can open the files.
