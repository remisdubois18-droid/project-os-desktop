/**
 * D-341 (décision du propriétaire du 2026-12-15) — LibreOffice embarqué dans l'installateur Windows, installé seulement si
 * la case de la page « LibreOffice » est cochée : version du script NSIS identique au MSI préparé, extraction sans droits
 * d'administrateur, MSI retiré après le choix, retrait à la désinstallation mais pas à une mise à jour, choix gardé et
 * réglable en mode silencieux. Le script est compilé par le vrai makensis (cache d'electron-builder) quand il est là.
 * Rien n'est exécuté sous Windows ici : l'installation réelle reste à la recette Windows.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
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
    expect(bundledLibreOffice({ LOCALAPPDATA: 'C:\\Users\\x\\AppData\\Local' })).toBe(join('C:\\Users\\x\\AppData\\Local', 'Programs', 'Project OS LibreOffice', 'LibreOffice', 'program', 'soffice.exe'));
    expect(bundledLibreOffice({})).toBeNull();
  });

  it('installation : extraction administrative sans fenêtre, runtime Visual C++ local, MSI retiré, échec dit sans bloquer', () => {
    expect(nsh).toContain(`ExecWait '"$SYSDIR\\msiexec.exe" /a "$R0" /qn TARGETDIR="\${POS_LO_DIR}"' $1`);
    expect(nsh).toContain('CopyFiles /SILENT "${POS_LO_DIR}\\System64\\*.dll" "${POS_LO_DIR}\\LibreOffice\\program"');
    expect(nsh).toMatch(/WriteRegStr HKCU "\$\{POS_LO_REG\}" "LibreOffice" \$posLoChoice\r?\n {2}; L'installateur de LibreOffice ne sert plus[^\n]*\r?\n {2}Delete \$R0/);
    expect(nsh).toContain("LibreOffice n'a pas pu être installé (code $1) ; Project OS fonctionne sans lui.");
    // Case décochée : seule la copie installée par Project OS (témoin présent) est retirée.
    expect(nsh).toMatch(/\$\{Else\}\r?\n {4}\$\{If\} \$\{FileExists\} "\$\{POS_LO_MARK\}"\r?\n[^\n]*\r?\n {6}RMDir \/r "\$\{POS_LO_DIR\}"/);
  });

  it('choix : case cochée par défaut, dernier choix gardé, /LIBREOFFICE=0|1 en mode silencieux ; page après le dossier', () => {
    expect(nsh).toContain('${GetOptions} $1 "/LIBREOFFICE=" $2');
    expect(nsh).toMatch(/StrCpy \$posLoChoice "1"\r?\n {2}ReadRegStr \$0 HKCU "\$\{POS_LO_REG\}" "LibreOffice"/);
    expect(nsh).toMatch(/!macro customPageAfterChangeDir\r?\n {2}Page custom posLibreOfficePage posLibreOfficeLeave\r?\n!macroend/);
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
});
