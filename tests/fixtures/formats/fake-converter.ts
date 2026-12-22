/**
 * Convertisseur **simulé** pour les essais (mission 4 de L, FMT-4 et FMT-5) : un exécutable qui accepte les arguments
 * de LibreOffice (`--version`, `--convert-to <cible> --outdir <dossier> <fichiers>`) et produit un résultat factice. Il
 * prouve la chaîne du produit (détection, isolement, contrôle du résultat, écriture), jamais une conversion réelle.
 *
 * Comportement choisi par `FAKE_CONVERTER_MODE` (lu à chaque lancement) :
 * - `ok` (défaut) : PDF minimal pour la cible `pdf` ; pour une cible `docx`, `xlsx`, `pptx`, copie telle quelle de
 *   l'entrée si c'est déjà une archive (un fichier OOXML renommé en `.doc`, `.xls`, `.ppt` simule le binaire ancien) ;
 * - `text-only` : seuls les textes (`.fodt`, `.odt`, `.docx`, `.doc`, `.rtf`…) sont convertis ;
 * - `fail` : rien de produit, message d'erreur de LibreOffice ;
 * - `hang` : ne se termine jamais (délai) ; `hang-child` : lance en plus un petit-enfant qui ne se termine jamais
 *   (identifiant écrit dans `FAKE_CONVERTER_PID`), comme `soffice` lance `soffice.bin` ;
 * - `wait` : attend que le fichier `FAKE_CONVERTER_GATE` existe, puis fait comme `ok` (espace fermé pendant la conversion) ;
 * - `not-pdf` : produit un fichier qui n'est pas un PDF ;
 * - `huge` : produit un fichier de 2 Mo.
 * Chaque lancement ajoute une ligne JSON à `FAKE_CONVERTER_LOG` (arguments, entrées, profil lu).
 */
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SCRIPT = String.raw`
const fs = require('node:fs');
const path = require('node:path');
const args = process.argv.slice(2);
const mode = process.env.FAKE_CONVERTER_MODE || 'ok';
const log = process.env.FAKE_CONVERTER_LOG;
if (args.includes('--version')) {
  process.stdout.write('LibreOffice 24.8.0.1 abcdef (simulé)\n');
  process.exit(0);
}
const i = args.indexOf('--convert-to');
const target = args[i + 1];
const outDir = args[args.indexOf('--outdir') + 1];
const inputs = args.slice(args.indexOf('--outdir') + 2);
const profileArg = args.find((a) => a.startsWith('-env:UserInstallation='));
let profile = null;
try {
  const dir = new URL(profileArg.slice('-env:UserInstallation='.length));
  profile = fs.readFileSync(path.join(require('node:url').fileURLToPath(dir), 'user', 'registrymodifications.xcu'), 'utf8');
} catch {}
if (log) fs.appendFileSync(log, JSON.stringify({ args, inputs, profile, mode }) + '\n');
if (mode === 'hang') setInterval(() => {}, 1000);
else if (mode === 'hang-child') {
  // Petit-enfant (comme soffice.bin lancé par soffice) : son identifiant est écrit pour l'essai de l'arrêt du groupe.
  const kid = require('node:child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  if (process.env.FAKE_CONVERTER_PID) fs.writeFileSync(process.env.FAKE_CONVERTER_PID, String(kid.pid));
  setInterval(() => {}, 1000);
}
else {
  while (mode === 'wait' && !fs.existsSync(process.env.FAKE_CONVERTER_GATE)) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
  const TEXT = /\.(fodt|odt|ott|docx|dotx|docm|dotm|doc|dot|rtf)$/i;
  for (const input of inputs) {
    if (mode === 'fail') continue;
    if (mode === 'text-only' && !TEXT.test(input)) continue;
    const ext = target.split(':')[0];
    const out = path.join(outDir, path.basename(input).replace(/\.[^.]+$/, '') + '.' + ext);
    if (mode === 'huge') fs.writeFileSync(out, Buffer.alloc(2 * 1024 * 1024, 65));
    else if (mode === 'not-pdf') fs.writeFileSync(out, 'ceci n’est pas un PDF');
    else if (ext === 'pdf') fs.writeFileSync(out, '%PDF-1.4\n% simulé depuis ' + path.basename(input) + '\n%%EOF\n');
    else if (process.env.FAKE_CONVERTER_OUTPUT_DIR && fs.existsSync(path.join(process.env.FAKE_CONVERTER_OUTPUT_DIR, 'source.' + ext))) fs.copyFileSync(path.join(process.env.FAKE_CONVERTER_OUTPUT_DIR, 'source.' + ext), out);
    else {
      const data = fs.readFileSync(input);
      if (data[0] === 0x50 && data[1] === 0x4b) fs.writeFileSync(out, data);
    }
  }
  if (mode === 'fail') process.stderr.write('Error: source file could not be loaded\n');
}
`;

/** Contenu du lanceur `soffice.cmd` pour un chemin de Node donné (`%` doublés : jamais une variable ; MC33-L-2). */
export function windowsLauncher(nodePath: string): string {
  return `@echo off\r\n"${nodePath.replace(/%/g, '%%')}" "%~dp0faux-soffice.cjs" %*\r\n`;
}

/**
 * Écrit le convertisseur simulé (script Node et lanceur exécutable) ; rend le chemin du lanceur. Sous Windows
 * (LIV-20261002-1400-L), le lanceur est `soffice.cmd`, qui appelle le Node des essais (`%` doublés : jamais une
 * variable) sur le script voisin (`%~dp0` : chemin jamais écrit dans le lanceur) ; le produit le lance par `cmd.exe`
 * (`batchCommandLine` de `converter.ts`). Sous Linux et macOS : script `#!/bin/sh`, inchangé.
 */
export function writeFakeConverter(dir = mkdtempSync(join(tmpdir(), 'faux-convertisseur-')), platform: NodeJS.Platform = process.platform): string {
  const js = join(dir, 'faux-soffice.cjs');
  writeFileSync(js, SCRIPT);
  if (platform === 'win32') {
    const launcher = join(dir, 'soffice.cmd');
    writeFileSync(launcher, windowsLauncher(process.execPath));
    return launcher;
  }
  const launcher = join(dir, 'soffice');
  writeFileSync(launcher, `#!/bin/sh\nexec "${process.execPath}" "${js}" "$@"\n`);
  chmodSync(launcher, 0o755);
  return launcher;
}
