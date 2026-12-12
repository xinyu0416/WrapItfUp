# Public edition / 公開版

The public repository includes application source, generic examples, authored helper scripts, public tests and documentation. It excludes private manuals, manual page images, original external-tool source, private example projects, internal verification records and proprietary stencil payloads.

`assembly-toolchain-assets.js` contains empty `originals` and `references` objects. External tools must be supplied in the user's own environment. The application retains their input syntax and exports integration helpers; it does not redistribute those tools.

Source references and schema metadata are kept when needed for compatibility. A literal syntax keyword in an exporter is not a bundled company file. The artifact audit checks for prohibited assets and network clients; it supplements, rather than replaces, human review of new content.

The example in `examples/ExampleTop.wiu.json` is a generic two-module source/sink design with its matching Top RTL. The first-wire exercise and the 86-instance, 14-lane design are synthetic, self-contained examples. The editor reset command uses a generic StreamBuffer. The original two-module fixture remains the baseline for exported files. No test or build step reads a parent workspace, private archive or company folder.

公開版保留 `// realtek` 指令前綴供 .org 匯入與匯出. 這是檔案格式的一部分. 使用者另行提供 gen_top / gen_empty 執行環境. 公開版不附原工具、手冊、內部專案或內部驗證資料.
