/**
 * Lanceur d'essai à la place de Windows PowerShell pour le convertisseur Microsoft Office (D-341) : mêmes entrées que le
 * vrai (`-EncodedCommand`, variables `POS_OFFICE_*`), trace de chaque appel dans `<dossier>/journal.jsonl`. Désigné par
 * `PROJECT_OS_CONVERTER=office:<chemin>` (sources seulement). Variables d'essai : `FAKE_OFFICE_APPS` (familles présentes,
 * par défaut les trois), `FAKE_OFFICE_PDF` et `FAKE_OFFICE_OOXML` (fichiers rendus), `FAKE_OFFICE_FAIL` (échec d'Office).
 */
import { spawnSync } from 'node:child_process';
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
  return windowsLauncher(directory, path);
}

/**
 * Windows ne lit pas la ligne « #! ». Une enveloppe .cmd ne convient pas : le script encodé (`-EncodedCommand`, ≈ 12 500
 * caractères) dépasse la ligne de commande de cmd.exe (8 191 caractères), qui la tronque, et la détection lit alors
 * « absent » (recette Windows du 2026-12-16). Un petit programme .exe, compilé avec le compilateur C# du .NET Framework
 * livré avec Windows, relance Node sur le script en lui passant la ligne de commande telle quelle (limite 32 767).
 */
function windowsLauncher(directory: string, script: string): string {
  const csc = join(process.env.SystemRoot ?? 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  const exe = join(directory, 'faux-powershell.exe');
  const source = join(directory, 'faux-powershell.cs');
  const lit = (text: string) => JSON.stringify(text);
  writeFileSync(source, `using System.Diagnostics;
static class Lanceur {
  static int Main() {
    string line = System.Environment.CommandLine.TrimStart();
    int end = line.StartsWith("\\"") ? line.IndexOf('"', 1) + 1 : line.IndexOf(' ');
    string rest = end <= 0 || end >= line.Length ? "" : line.Substring(end);
    var info = new ProcessStartInfo(${lit(process.execPath)}, "\\"" + ${lit(script)} + "\\"" + rest) { UseShellExecute = false };
    using (var p = Process.Start(info)) { p.WaitForExit(); return p.ExitCode; }
  }
}
`);
  const built = spawnSync(csc, ['/nologo', '/target:exe', `/out:${exe}`, source], { encoding: 'utf8', windowsHide: true });
  if (built.status !== 0) throw new Error(`Lanceur d'essai Office non compilé (${csc}) : ${built.stdout}${built.stderr}`);
  return exe;
}
