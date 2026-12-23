# Local XLSB data exporter

The unmodified SheetJS CE 0.20.3 module in `vendor/xlsx-0.20.3/` comes from the official HTTPS Git repository,
tag `v0.20.3` (annotated, unsigned), commit `8a7cfd47bde8258c0d91df6a737bf0136699cdf8`.
The official GitHub README points to `https://git.sheetjs.com/sheetjs/sheetjs.git`.
The old npm/GitHub package is not used. No npm dependency, upstream install script or corpus is required.

`node scripts/sheetjs/prepare.mjs` verifies the pinned source hashes and prepares `build/sheetjs` offline.
The exact runtime set is `xlsx.mjs`, `worker.mjs`, `component.json`, `LICENSE`, `THIRD_PARTY_NOTICES.txt` and
`provenance.json`. The app's common package/license checks must cover these files before distribution.
Nothing is downloaded by the prepared application. Git tag and file hashes are provenance/integrity evidence,
not an upstream cryptographic signature. The module has no runtime npm dependencies.

The caller validates the bounded source ZIP/XML and rejects formulas and unqualified structures before running
`worker.mjs`, a module without file, process or network access: bytes in, bytes and counts out. It constructs a data-only workbook, preserves
qualified sheet/cell/merge/date structure and checks the resulting binary workbook with the same SheetJS reader.
This return check is not an independent parser. Tests open synthetic results with LibreOffice when available.
No Microsoft Excel or Windows compatibility is inferred from those Linux tests.

The small profile has 8 sheets, 10,000 cells and range positions, 1,000,000 text code units, source 5 MiB,
expanded ZIP 20 MiB and result 10 MiB limits. The 10k-cell research fixture measured about 242 MiB RSS under Node.
In the application (SAP-06, 2026-12-23) the conversion runs in a hidden sandboxed window without Node, files or network
(`src/main/sealed-page.ts`), stopped after 30 s or above 768 MiB. The engine and `worker.mjs` are served to it from memory
only when they carry the hashes pinned in the application. Under Node (tests) the same module runs in a separate process
under the permission model (`--permission`, reads and writes limited to its working directory, no child process, worker
thread or addon); network access is not covered by that model.
No API destination, user path, script, URL or environment value is taken from a document. The caller alone
authorizes and atomically publishes the validated bytes after rechecking session, permissions and source version.
