/**
 * Lanceur d'essai à la place de Windows PowerShell pour le convertisseur Microsoft Office (D-341) : mêmes entrées que le
 * vrai (`-EncodedCommand`, variables `POS_OFFICE_*`), trace de chaque appel dans `<dossier>/journal.jsonl`. Désigné par
 * `PROJECT_OS_CONVERTER=office:<chemin>` (sources seulement). Variables d'essai : `FAKE_OFFICE_APPS` (familles présentes,
 * par défaut les trois), `FAKE_OFFICE_PDF` et `FAKE_OFFICE_OOXML` (fichiers rendus), `FAKE_OFFICE_FAIL` (échec d'Office).
 */
import { chmodSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function writeFakeOffice(directory: string): string {
  const path = join(directory, 'faux-powershell');
  writeFileSync(path, `#!${process.execPath}
const fs = require('node:fs');
const e = process.env;
const at = process.argv.indexOf('-EncodedCommand');
const script = at > 0 ? Buffer.from(process.argv[at + 1], 'base64').toString('utf16le') : '';
fs.appendFileSync(${JSON.stringify(join(directory, 'journal.jsonl'))}, JSON.stringify({ args: process.argv.slice(2, at), script, mode: e.POS_OFFICE_MODE, input: e.POS_OFFICE_IN, output: e.POS_OFFICE_OUT, family: e.POS_OFFICE_FAMILY, format: e.POS_OFFICE_FORMAT, pdf: e.POS_OFFICE_PDF, pidFile: e.POS_OFFICE_PIDFILE, inputExists: !!e.POS_OFFICE_IN && fs.existsSync(e.POS_OFFICE_IN) }) + '\\n');
if (e.POS_OFFICE_MODE === 'detect') {
  const apps = (e.FAKE_OFFICE_APPS ?? 'text,spreadsheet,presentation').split(',');
  const out = {};
  for (const [f, id] of [['text', 'Word.Application.16'], ['spreadsheet', 'Excel.Application.16'], ['presentation', 'PowerPoint.Application.16']]) out[f] = { present: apps.includes(f), version: apps.includes(f) ? id : null };
  console.log(JSON.stringify(out));
  process.exit(0);
}
if (e.FAKE_OFFICE_FAIL) { console.log(JSON.stringify({ ok: false, error: e.FAKE_OFFICE_FAIL })); process.exit(1); }
fs.copyFileSync(e.POS_OFFICE_PDF === '1' ? e.FAKE_OFFICE_PDF : e.FAKE_OFFICE_OOXML, e.POS_OFFICE_OUT);
console.log(JSON.stringify({ ok: true }));
`);
  chmodSync(path, 0o755);
  if (process.platform !== 'win32') return path;
  // Windows ne lit pas la ligne « #! » : une enveloppe .cmd lance le même script avec Node.
  const cmd = join(directory, 'faux-powershell.cmd');
  writeFileSync(cmd, `@"${process.execPath}" "${path}" %*\r\n`);
  return cmd;
}
