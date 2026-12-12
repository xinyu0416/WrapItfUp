# WrapItfUp architecture / 架構

## Repository boundary

`index.html` is the source shell. Its classic scripts and styles retain their reviewed order. `tools/build.mjs` substitutes these local references without bundling transformations, minification, or dependency resolution. Both Pages and offline HTML are produced by the same function. The r125 extraction baseline remains in tests. r126 changes selected workflow modules explicitly; untouched runtime files retain their baseline hashes.

The directory convention follows WaveASecond. A React/Vite conversion is unnecessary for this structural release. No private baseline directory is needed to build or test this repository.

## Data ownership / 資料責任

| Layer | Fields / files | Contract |
| --- | --- | --- |
| Design | `schema`, `top`, `modules`, `instances`, `nets`, `connections`, `assigns` | Electrical and naming intent; the source for exports |
| Module definition | Stable `id`, `name`, `ports`, `parameters` | One definition can be referenced by multiple instances |
| Instance | Stable `id`, `name`, `module`, parameter overrides | Ports bind through instance IDs, not drawing coordinates |
| Connection | `instance`, `port`, `expr` | Missing binding differs from deliberate empty string; expressions may be constants or nets |
| Imported source | `rtlSources`, import metadata | Preserve original source bytes and edit restrictions |
| Diagram state | `workbook.diagrams`, `graphPositions`, `wireRoutes` | Visual geometry must not redefine electrical connectivity |
| Session workspace | Envelope `workspace` | Active page, selection and disclosure state |
| Persistence | `format: "WrapItfUp"` envelope, version, integrity metadata | `workbook.envelope()` writes; `workbook.read()` validates and migrates supported formats |
| History | `history.js`, `history-flow-r118.js` | Transaction patches with scope; dependent changes cannot be silently partially undone |

「定義」與「實例」分開。刪除定義時，先計算受影響的實例、端口綁定、來源及圖面，再以單筆交易更新；Undo 必須恢復整筆資料。畫面收合狀態以穩定 ID 保存，不應因搜尋或重新渲染自動反轉。

## Runtime responsibilities

| Files | Purpose |
| --- | --- |
| `assembly-core.js`, `assembly-parser.js` | Model validation, RTL/org parsing and generation |
| `workbook.js`, `assembly-actions.js` | Normalize, save/load, module/instance editing and cascade deletion |
| `assembly-defines.js`, `assembly-bundle.js`, `assembly-company.js` | Mode resolution and external-tool delivery |
| `delivery-assets.js`, `delivery-transfer.js` | Authored handoff helpers and integrity-aware transfer |
| `assembly-toolchain-assets.js` | Empty compatibility shim; never a place to bundle private tools |
| `editor.js`, `assembly-ui.js` | Retained interface editor and assembly UI orchestration |
| `signal-table-model-r120.js`, `interaction-r124.js` | Table planning, names and persistent disclosures |
| `graph-*.js`, routing/geometry modules | Layout, connection geometry and rendering |
| `native-visio-*.js` and related modules | Native Visio drawing export |
| `shortcut-routing.js`, history and workspace modules | Command routing, history and workspace behavior |
| `*.css` | Ordered style layers; original style IDs remain in the shell |

## Large designs in r149 / 大型設計

- `group-diagram.js` and `group-diagram-ui.js` collect connections by group or instance. Group membership is optional. A summary edge can include nets flowing in opposite directions.
- `pair-wiring.js` projects the shared endpoint index onto two owners. `pair-wiring-ui.js` sends edits to the project host. Reversing the selected owners must preserve each net's electrical direction.
- `assembly-ui.js` renders only the current table window and an active edit. Filtering and bulk selection use the complete row model. `workspace-ui.js` shares commands and status across Top views.
- `practice-project.js` builds the first connection exercise. The compressed synthetic 14-lane workbook is embedded in `assembly-ui.js`. The large-project regression reads this same fixture and checks connectivity and exported RTL after save and reload.
- `rtl-rename-refs.js` and `rtl-module-rename.js` handle source references during module rename. Unsupported source edits retain their restrictions.

## Version and schema policy

- Product/repository/artifact prefix: **WrapItfUp**. npm identifier: `wrapitfup`.
- Product version is in `src/release.js` and `package.json`; it is separate from saved-project schema versions.
- Existing runtime filenames with older revision suffixes remain stable to avoid breaking relative imports and behavior ordering.
- Do not bump project schema solely because source files moved.
- Do not change org syntax tokens to cosmetically remove a vendor word; source syntax is an interoperability contract, not a bundled document.

## Release contract

Tests cover public behavior and generic exported-file bytes. The build test verifies every current script is embedded exactly once in source order, with no runtime external file dependency. Generic delivery tests retain the original 18-file baseline and allow only the four intentional documentation/version changes. RTL, org, cfg and handoff helper outputs remain byte-compared to r125.

Any future split of the large retained editor or CSS layers should be a separate, verified change. This release makes source reviewable without claiming the legacy implementation is fully modularized.

## r126 workflow boundaries

`assembly-actions.planRemoveNets()` computes the deletion impact without mutation; `removeNets()` rejects opaque references and cleans related bindings, assignments, Empty ties and route caches. `workbook.applyDiagram()` invokes the same plan for Top interface deletions. The UI confirms the complete result and commits one history patch.

`assembly-bundle.validate()` remains the authoritative per-mode Empty validator. `assembly-company.emptyValidation()` merges ASIC/FPGA results for both the editor and work-package export. The editor retains orphan/duplicate ties as editable draft rows and feeds the full draft to this same validator; filtering never discards hidden invalid data.

`connection-review.js` proposes data-only candidates. Selecting a candidate does not modify the project; the combined preview is validated before one commit. Signedness and resolved widths are preserved. No ambiguous candidate or Top promotion is silently selected.

The transfer wizard does not connect to Linux. Copy state is local; pasted receiver output establishes only a user-supplied receipt/hash confirmation. Generation and compilation/simulation remain unverified until separately executed. `startup.js` reveals the shell only after the editor/workspace has initialized.

## r128 per-instance presentation

`workbook.instanceLayouts[instanceId]` stores `shape`, minimum `width`, `pinSides` keyed by stable module-port ID, `compact`, and expanded group keys. This metadata does not modify module ports, instance parameter values, nets, assignments or bindings. Removing an instance clears its layout in the same undo patch. `instance-layout.js` computes four-sided geometry consumed by the shared scene and SVG/VBS exporters. Automatic routing reserves an outward corridor on every supported pin side.

`interaction-r128.js` shares suffix allocation, range-preserving wire parsing and focus-preserving repaint scheduling. Pointer-down commits defer replacement until the click can reach its intended target; live diagram dragging continues to render immediately. Uncommitted field drafts remain separate from the serialized project and block save until corrected or cancelled.

## System workspace, r150

- `system-workspace.js` mounts inside the existing assembly shell. It dispatches to the normal commit, sheet, two-endpoint inspection, download and undo handlers. A camera in `workspace.system` remembers the project, page, functional scope, active interface, channel and bit endpoints. Selecting a diagram item does not create a second electrical endpoint.
- `workbook.architecture` holds optional per-instance dictionaries for paths, roles, domains, partitions and notes. Each key names one Top instance ID. A slash separates up to twelve functional levels. A tentative grouping derived from names is kept out of this data until it is explicitly applied. One domain label per instance is supported. For multi-clock IP use notes and inspect both clock pins.
- `system-hierarchy.js` separately reads explicit module instantiations. It does not elaborate generates or instantiate new modules. `system-links.js` resolves direct expressions and equal-width aliases, retains port ranges and marks unsupported mappings. `system-bits.js` renders packed ranges. `system-topology.js` aggregates concrete endpoint pairs by functional root. `system-map.js` and `system-topology.js` render independent SVGs with links back to the same IDs.
- `system-placement.js` computes an optional presentation patch for a single instance. It checks the preview and manual layout constraints before applying. `graph-layout.js` and `pair-wiring.js` share the resulting instance-specific sides. The module definition remains shared.
- The desktop panel retains the existing Top tabs. Controls use 13–14 px text and 31 px targets, a 288–360 px inspector, a flexible canvas and 13–14 px technical labels. Diagram arrows indicate direction by geometry and stroke. On narrow screens the common endpoint sits above the connections. Focusing a single interface keeps the other links available.
- `system-demo.js` defines two independent entry points. Atlas exercises large-scale wiring with editable interface stubs. The small fold example includes real nested combinational RTL. Production sources and project data are never bundled into either example.
