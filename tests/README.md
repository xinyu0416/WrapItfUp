# WrapItfUp tests

Run `npm test`. Fixtures are public and generic. `expected-public.json` freezes all output files from the public example before source extraction. `source-baseline.json` records the preceding public HTML and runtime hashes. Update baselines only with an explained intentional behavior change and reviewed replacement output.

The large-project tests read the homepage fixture and verify 17 nets between two stages, reverse flow control, a two-binding rename, project reload and Verilog export. The receiver and runner checks need Linux, Bash and Python 3. Use Linux or WSL to run the complete suite. See [r149 verification](../docs/VERIFICATION-r149.md).
