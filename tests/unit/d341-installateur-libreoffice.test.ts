/**
 * D-341 (décision du propriétaire du 2026-12-15) — LibreOffice embarqué dans l'installateur Windows, installé seulement si
 * la case de la page « LibreOffice » est cochée : version du script NSIS identique au MSI préparé, extraction sans droits
 * d'administrateur, MSI retiré après le choix, retrait à la désinstallation mais pas à une mise à jour, choix gardé et
 * réglable en mode silencieux. Le script est compilé par le vrai makensis (cache d'electron-builder) quand il est là.
 * Rien n'est exécuté sous Windows ici : l'installation réelle reste à la recette Windows.
 */
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { LIBREOFFICE } from '../../scripts/prepare-libreoffice.mjs';
import { bundledLibreOffice } from '../../src/backend/modules/documents/converter';

const nsh = readFileSync(resolve('build/installer.nsh'), 'utf8');
const scratch = mkdtempSync(join(tmpdir(), 'd341-nsis-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

/** makensis Linux du cache d'electron-builder (téléchargé par une construction Windows), ou `null`. */
function makensis(): { exe: string; dir: string } | null {
  const cache = join(homedir(), '.cache', 'electron-builder');
  if (!existsSync(cache)) return null;
  for (const version of readdirSync(cache).filter((n) => n.startsWith('nsis-') && !n.startsWith('nsis-resources'))) {
    for (const sub of readdirSync(join(cache, version))) {
      const exe = join(cache, version, sub, 'linux', 'makensis');
      if (existsSync(exe)) return { exe, dir: join(cache, version, sub) };
    }
  }
  return null;
}

describe('installateur Windows : page LibreOffice (D-341)', () => {
  it('version du script = version du MSI préparé ; dossier par compte ; programme retenu en premier par le convertisseur', () => {
    expect(nsh).toContain(`!define POS_LO_VERSION "${LIBREOFFICE.version}"`);
    expect(nsh).toContain('!define POS_LO_DIR "$LOCALAPPDATA\\Programs\\Project OS LibreOffice"');
    expect(bundledLibreOffice({ LOCALAPPDATA: 'C:\\Users\\x\\AppData\\Local' })).toBe(join('C:\\Users\\x\\AppData\\Local', 'Programs', 'Project OS LibreOffice', 'program', 'soffice.exe'))
    // D-373 : même emplacement dans le script NSIS (l'extraction ne crée pas de sous-dossier « LibreOffice »).
    expect(nsh).toContain('!define POS_LO_SOFFICE "${POS_LO_PROGRAM}\\soffice.exe"');
    expect(nsh).toContain('!define POS_LO_PROGRAM "${POS_LO_DIR}\\program"');
    expect(bundledLibreOffice({})).toBeNull();
  });

  it('installation : extraction administrative sans fenêtre, runtime Visual C++ local, MSI retiré, échec dit sans bloquer', () => {
    expect(nsh).toContain(`ExecWait '"$SYSDIR\\msiexec.exe" /a "$R0" /qn /l*v "$TEMP\\project-os-libreoffice.log" TARGETDIR="\${POS_LO_DIR}"' $1`);
    // System64 contient aussi des copies ARM64 de mêmes noms : seules les DLL x64 (machine PE 8664) sont copiées.
    expect(nsh).toMatch(/Call posPeMachine\r?\n {10}Pop \$0\r?\n {10}\$\{If\} \$0 == "8664"\r?\n {12}CopyFiles \/SILENT "\$\{POS_LO_DIR\}\\System64\\\$3" "\$\{POS_LO_PROGRAM\}"/);
    expect(nsh).toContain('CopyFiles /SILENT "${POS_LO_DIR}\\Fonts\\*.*" "${POS_LO_DIR}\\share\\fonts\\truetype"');
    expect(nsh).toMatch(/WriteRegStr HKCU "\$\{POS_LO_REG\}" "LibreOffice" \$posLoChoice\r?\n {2}\$\{EndIf\}\r?\n {2}; L'installateur de LibreOffice ne sert plus[^\n]*\r?\n {2}Delete \$R0/);
    expect(nsh).toContain("LibreOffice n'a pas pu être installé (code $1, journal : $TEMP\\project-os-libreoffice.log) ; Project OS fonctionne sans lui.");
    // Case décochée : seule la copie installée par Project OS (témoin présent) est retirée.
    expect(nsh).toMatch(/\$\{Else\}\r?\n {4}\$\{If\} \$\{FileExists\} "\$\{POS_LO_MARK\}"\r?\n[^\n]*\r?\n {6}RMDir \/r "\$\{POS_LO_DIR\}"/);
  });

  it('choix : case cochée par défaut, dernier choix gardé, /LIBREOFFICE=0|1 en mode silencieux ; page après le dossier', () => {
    expect(nsh).toContain('${GetOptions} $1 "/LIBREOFFICE=" $2');
    expect(nsh).toMatch(/ReadRegStr \$0 HKCU "\$\{POS_LO_REG\}" "LibreOffice"\r?\n {2}\$\{If\} \$0 == "0"\r?\n {2}\$\{OrIf\} \$0 == "1"\r?\n {4}StrCpy \$posLoChoice \$0\r?\n {2}\$\{ElseIf\} \$\{Silent\}\r?\n {2}\$\{AndIf\} \$\{isUpdated\}\r?\n {4}StrCpy \$posLoChoice "0"\r?\n {2}\$\{Else\}\r?\n {4}StrCpy \$posLoChoice "1"/);
    // Fonctions DANS la macro des pages (développée après MUI2) ; installation pour tous : pas de LibreOffice.
    expect(nsh).toMatch(/!macro customPageAfterChangeDir\r?\nVar posLoChoice[\s\S]*\r?\n {2}Page custom posLibreOfficePage posLibreOfficeLeave\r?\n!macroend/);
    expect(nsh).toMatch(/Function posLibreOfficePage\r?\n {2}\$\{If\} \$installMode == "all"\r?\n {4}StrCpy \$posLoChoice "0"\r?\n {4}Abort/);
    expect(nsh).toMatch(/!macro customInstall\r?\n {2}Call posLibreOfficeInstall\r?\n!macroend/);
  });

  it('désinstallation : LibreOffice retiré, sauf pendant une mise à jour', () => {
    const un = nsh.slice(nsh.indexOf('!macro customUnInstall'));
    expect(un).toMatch(/\$\{IfNot\} \$\{isUpdated\}\r?\n {4}RMDir \/r "\$\{POS_LO_DIR\}"\r?\n {4}DeleteRegValue HKCU "\$\{POS_LO_REG\}" "LibreOffice"/);
  });

  const tool = makensis();
  it.skipIf(!tool)('compilé par makensis (installateur et désinstallateur, avertissements en erreurs)', () => {
    const bench = resolve('tests/fixtures/nsis/banc-installateur.nsi');
    for (const extra of [[], ['-DBUILD_UNINSTALLER']]) {
      const out = join(scratch, `banc${extra.length}.exe`);
      const r = spawnSync(tool!.exe, ['-V2', `-DPOS_INSTALLER_NSH=${resolve('build/installer.nsh')}`, `-DPOS_OUT=${out}`, ...extra, bench], { encoding: 'utf8', env: { ...process.env, NSISDIR: tool!.dir } });
      expect(r.status, `${r.stdout}\n${r.stderr}`).toBe(0);
      expect(existsSync(out)).toBe(true);
    }
  });

  // Construction réelle par electron-builder (script généré, en-tête commun, pages de l'assistant) : c'est là que la
  // macro customPageAfterChangeDir est développée après MUI2. Wine ne fonctionne pas ici : un faux « wine » extrait le
  // désinstallateur intégré par le lecteur d'electron-builder (UninstallerReader) au lieu d'exécuter l'installateur.
  it.skipIf(!tool)('construit par electron-builder (--prepackaged, faux wine) avec la page LibreOffice', () => {
    const toolset = join(scratch, 'faux-wine');
    mkdirSync(join(toolset, 'bin'), { recursive: true });
    mkdirSync(join(toolset, 'wine-home'));
    mkdirSync(join(toolset, 'lib'));
    const reader = resolve('node_modules/app-builder-lib/out/targets/nsis/nsisUtil.js');
    writeFileSync(
      join(toolset, 'bin', 'wine'),
      `#!/bin/sh\n[ "$1" = "--version" ] && { echo wine-faux; exit 0; }\nexec "${process.execPath}" -e 'const p=require("path");const {UninstallerReader}=require(${JSON.stringify(reader)});const i=process.argv[1];UninstallerReader.exec(i,p.join(p.dirname(i),p.basename(i,"exe")+"__uninstaller.exe")).catch(e=>{console.error(e);process.exit(1)})' "$1"\n`,
    );
    chmodSync(join(toolset, 'bin', 'wine'), 0o755);
    const app = join(scratch, 'app');
    mkdirSync(join(app, 'resources'), { recursive: true });
    writeFileSync(join(app, 'Project OS.exe'), 'MZ');
    writeFileSync(join(app, 'resources', 'app.asar'), 'x');
    const out = join(scratch, 'out');
    const cli = resolve('node_modules/electron-builder/cli.js');
    const r = spawnSync(process.execPath, [cli, '--win', 'nsis', '--x64', '--prepackaged', app, `-c.directories.output=${out}`, '--publish', 'never'], {
      encoding: 'utf8',
      env: { ...process.env, ELECTRON_BUILDER_WINE_TOOLSET_DIR: toolset, CSC_IDENTITY_AUTO_DISCOVERY: 'false' },
      timeout: 300_000,
    });
    expect(r.status, `${r.stdout}\n${r.stderr}`).toBe(0);
    const setup = readdirSync(out).find((n) => /^Project-OS-Setup-.*\.exe$/.test(n));
    expect(setup, readdirSync(out).join(', ')).toBeDefined();
    expect(statSync(join(out, setup!)).size).toBeGreaterThan(100_000);
  }, 320_000);
});
