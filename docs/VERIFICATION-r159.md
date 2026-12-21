# WrapItfUp r159 verification

## Interface diagram alignment

In the diagram or split view, open **訊號對齊**. Try **左側 → 靠上** and **右側 → 置中** with many inputs and three outputs. Select **靠下** on either side, resize the block, then undo, redo, save and reopen. The chosen edges and row spacing should remain stable. The setting belongs to the current interface sheet.

- Five new tests in `tests/signal-alignment-r159.test.js` passed. They cover all nine combinations, empty sides, spacers, a single pin, dense rows, old and malformed settings, no-op changes, sheet isolation, history, project integrity and a shared v2 module. They compare generated Verilog, org text, source files and connections.
- In an offline Chrome session, a 12-left / 3-right drawing with a clock, bus widths, a group and reverse-direction pins passed all nine combinations. Checked the editor's row positions, wires, group movement, resize grips and unchanged declaration text. Increasing block height by 20 moved a bottom-aligned column by 20 and a centered column by 10.
- Checked keyboard activation, adding a pin and spacer, undo and redo, switching between Top and a module, Ctrl+S, and opening the downloaded workbook in a fresh page. Checked the menu across desktop and narrow views, including split mode and the table-only view.
- Checked SVG signal and width coordinates and the generated VBS line coordinates and embedded workbook. No installed Visio, external generator, RTL simulation or equivalence run was performed.

## Local build

Windows with Node.js 24.22.3. Ran the individual commands behind the release check, as npm was unavailable.

```sh
node --test tests/*.test.js
node tools/build.mjs
node tools/audit-dist.mjs
node tools/build.mjs --offline
```

243 of 245 tests passed locally. Two pre-existing delivery tests require a POSIX environment. Windows could not start the `python3` command for the delivery runner, and the Bash receiver test requires an absolute Linux directory. Run the full suite on Linux with Bash and Python 3. No Linux CI result is claimed for this build.

The distribution audit passed. The website build and the offline HTML were byte-identical.

```text
SHA-256 c826f960494146f62ba9a3dd96ad6102ff323ba6f2fd55d8f13a0c1e20bcc0a5
```
