/**
 * Choix du propriétaire du 2026-12-22 (remplace la partie LibreOffice de D-341) : l'installateur Windows ne livre plus
 * LibreOffice ; il retire la copie installée pour le compte par une version précédente (environ 1,5 Go). Le script est compilé
 * par le vrai makensis (cache d'electron-builder) quand il est là. Rien n'est exécuté sous Windows ici : le retrait réel est
 * éprouvé par la recette Windows.
 */
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { inspectInstaller, installerPrograms } from '../../scripts/check-installer.mjs';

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

describe('installateur Windows : LibreOffice plus livré, ancienne copie retirée', () => {
  it('ni page, ni option, ni MSI ; seul le dossier que Project OS avait créé est visé', () => {
    expect(nsh).not.toMatch(/msiexec|LIBREOFFICE=|LibreOffice\.msi|customPageAfterChangeDir/);
    expect(nsh).toContain('!define POS_OLD_LO_DIR "$LOCALAPPDATA\\Programs\\Project OS LibreOffice"');
    const macro = /!macro posRemoveOldLibreOffice\n([\s\S]*?)!macroend/.exec(nsh)![1]!;
    expect(macro).toContain('RMDir /r "${POS_OLD_LO_DIR}"');
    expect(macro).toContain('DeleteRegValue HKCU "${POS_OLD_LO_REG}" "LibreOffice"');
  });

  it('« pour tous les utilisateurs » : rien n’est effacé ($LOCALAPPDATA y désigne C:\\ProgramData, ouvert à tous les comptes)', () => {
    const macro = /!macro posRemoveOldLibreOffice\n([\s\S]*?)!macroend/.exec(nsh)![1]!.trimEnd().split('\n');
    expect(macro[0]).toBe('  ${If} $installMode != "all"');
    expect(macro.at(-1)).toBe('  ${EndIf}');
    // Tout le reste est à l'intérieur de la garde.
    for (const line of macro.slice(1, -1)) expect(line).toMatch(/^ {4}/);
  });

  it('retrait à l’installation (donc à la mise à jour) et à la désinstallation', () => {
    expect(nsh).toMatch(/!macro customInstall\n {2}!insertmacro posRemoveOldLibreOffice\n!macroend/);
    expect(nsh.slice(nsh.indexOf('!macro customUnInstall'))).toContain('  !insertmacro posRemoveOldLibreOffice\n');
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
  // page du désinstallateur (customUnWelcomePage) est développée après MUI2. Wine ne fonctionne pas ici : un faux « wine » extrait le
  // désinstallateur intégré par le lecteur d'electron-builder (UninstallerReader) au lieu d'exécuter l'installateur.
  it.skipIf(!tool)('construit par electron-builder (--prepackaged, faux wine)', () => {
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
    // RGL-06 : l'installateur d'electron-builder, désinstallateur compris, ne contient que les modules déclarés.
    const exe = readFileSync(join(out, setup!));
    expect(inspectInstaller(exe)).toEqual([]);
    expect(installerPrograms(exe).filter((p) => p.nested)).toHaveLength(1);
  }, 320_000);
});
