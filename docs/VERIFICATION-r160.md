# WrapItfUp r160 verification

## Linux 發布驗證 / Release checks · 2026-12-21

Linux 使用 Node.js 24.24.0、Bash 和 Python 3 執行完整流程. 251 項全數通過, 無略過. Windows 預覽時失敗的 Python 交付腳本與 Bash 接收器在 Linux 均通過. 保留 org 輸出與接線回歸檢查.

```sh
npm ci --no-fund --no-audit
npm run release:check
sha256sum dist/index.html preview/WrapItfUp-r160-offline.html
```

All 251 tests passed locally on Linux, including the Python delivery runner and the Bash receiver (18 files in three batches). The public distribution audit passed. Both HTML outputs matched the original standalone file (2,500,903 bytes each). See the checksum below. For hosted Ubuntu results and Pages deployment, open the corresponding commit in [GitHub Actions](https://github.com/xinyu0416/WrapItfUp/actions/workflows/pages.yml). Pull requests build and test only. A push to main also deploys the site.

## Preview browser checks

On Windows, ran Chrome via Playwright with the browser context offline. Used the source editor and the embedded HTML. Public cases are available from the start page or in the examples directory.

| Test | Observed result |
| --- | --- |
| Open **試接一條線**, click the two highlighted data pads and inspect the design | Both 32-bit endpoints refer to `stream_data`. Repeated at 1366, 1024 and 768 px viewport widths. |
| Load `examples/ExampleTop.wiu.json`, switch between graph, overview, table and interface, and collapse and reopen the sidebar | The view switch remained available. The table query `data` survived a round trip to the interface. The Top interface remained accessible with the sidebar closed. |
| Open **找功能** with Ctrl+K, type **置中**, press Enter, center the right side, change views, save and open the download in a fresh tab | The independent right-side setting persisted. With several matches, Enter focused the first row. Up returned to the field. A query without matches showed the empty state. |
| Click **自動走線**, then repeat using the finder from the interface | Both paths opened a change preview, which was dismissed without applying. Checked the former **圖面設定** term opens the layout menu. |
| Open **探索 Atlas SoC**, scroll to the last module and change views | The sidebar switch stayed in view with 128 instances. The table showed 5,920 rows and the overview opened. Checked switching back with the sidebar collapsed. |
| Open **四埠子圖練習**, enter a shared body, visit the table and overview, then open boundary ports with the rail closed | The nested bar showed the current path and boundary ports. The finder returned to the parent. |

## Visible space on the same example

Chrome at 1366 × 768, default zoom, sidebar open. Measured CSS pixels with `getBoundingClientRect()` after loading the same example. The containers changed as follows.

| Area | r159 height | r160 height | Difference |
| --- | ---: | ---: | ---: |
| Architecture workspace | 478 | 610 | +132 |
| Wiring table | 517 | 565 | +48 |
| Detailed wiring canvas | 601 | 601 | 0 |

These measurements reflect one desktop layout. They do not establish how quickly a first-time user can find a command. The proposed usability checks in [WORKSPACE.md](WORKSPACE.md) still need user feedback.

## Earlier Windows preview

Windows with Node.js 24.22.3. npm was unavailable, so the release-check commands were run individually.

```sh
node --test --test-reporter=spec tests/*.test.js
node tools/build.mjs
node tools/audit-dist.mjs
node tools/build.mjs --offline
```

- 249 of 251 tests passed, including all six cases in `tests/workbench-r160.test.js`. The isolated table-rendering test now supplies the shared view tabs. Its row, edit and endpoint checks remain in place.
- The same two environment-dependent tests recorded in [r159](VERIFICATION-r159.md) failed. Starting `python3` returned EACCES. The Bash receiver rejected the Windows temporary path because it requires an absolute Linux path. Both passed in the Linux release check above.
- The distribution audit passed. The website and offline builds matched byte for byte (2,500,903 bytes). No external RTL generation, simulation, equivalence checking or installed Visio execution was performed for this release.

```text
SHA-256 3b407de497c45f8e6eab9bca1e1fe95f6dcde8a3f95a1935bec6a364949f6e52
```
