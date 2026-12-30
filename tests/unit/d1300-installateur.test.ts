/**
 * D-1300 à D-1305 (audit du 30/12/2026) — liste des fichiers posés (`scripts/liste-installateur.mjs`) et règles du script NSIS qui se lisent
 * sans Windows. La construction par electron-builder est dans installateur-sans-libreoffice.test.ts ; les parcours (fichier tenu,
 * application ouverte, disque plein, données près du programme) se jouent sous Windows, voir docs/decisions/D-1300.md.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

type Listing = { installedList(dir: string): { text: string; complete: boolean }; writeInstalledList(dir: string, out: string): void };
const { installedList, writeInstalledList } = (await import(resolve('scripts/liste-installateur.mjs'))) as Listing;

const scratch = mkdtempSync(join(tmpdir(), 'd1300-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
let made = 0;
function app(files: Record<string, string>): string {
  const dir = join(scratch, `app-${made++}`);
  for (const [path, text] of Object.entries({ 'Project OS.exe': 'MZ', ...files })) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}
const rows = (text: string) => text.split('\r\n').filter(Boolean).map((l) => ({ type: l[0], size: l.slice(1, 13).trim(), path: l.slice(13) }));

describe('liste des fichiers posés', () => {
  it('chaque fichier avec sa taille, ceux qu’écrit l’installateur sans taille, chaque dossier après son contenu', () => {
    const { text, complete } = installedList(app({ 'resources/app.asar': 'x'.repeat(12), 'resources/java/bin/java.dll': 'abc' }));
    const all = rows(text);
    expect(all.filter((r) => r.type === 'F').map((r) => [r.path, r.size]).sort()).toEqual([
      ['Project OS.exe', '2'],
      ['Uninstall Project OS.exe', ''],
      ['resources\\app.asar', '12'],
      ['resources\\java\\bin\\java.dll', '3'],
      ['uninstallerIcon.ico', ''],
    ]);
    expect(all.filter((r) => r.type === 'D').map((r) => r.path)).toEqual(['resources\\java\\bin', 'resources\\java', 'resources']);
    expect(complete).toBe(false);
  });

  it('édition complète reconnue ; en-tête relu par le script', () => {
    const out = join(scratch, 'genere');
    writeInstalledList(app({ 'resources/engine/models/whisper-small/encodeur.onnx': 'm' }), out);
    expect(readFileSync(join(out, 'liste.nsh'), 'utf8')).toMatch(/!define POS_LISTE_ECRITE\n!define POS_PLUS_LONG 51 .*\n!define POS_COMPLET/);
    expect(rows(readFileSync(join(out, 'fichiers.txt'), 'latin1')).length).toBeGreaterThan(4);
  });

  it('nom que NSIS ne relirait pas, ou programme absent : la construction s’arrête', () => {
    expect(() => installedList(app({ 'resources/modèle.txt': '' }))).toThrow(/Nom de fichier impossible/);
    expect(() => installedList(app({ 'resources/a$b.txt': '' }))).toThrow(/Nom de fichier impossible/);
    const empty = join(scratch, 'vide');
    mkdirSync(empty);
    expect(() => installedList(empty)).toThrow(/absent/);
  });

  it('nom nouveau à la racine du programme (montée d’Electron) : à déclarer avant de construire', () => {
    expect(() => installedList(app({ 'ffmpeg.dll': '', 'nouveau.dll': '' }))).toThrow(/POS_ROOT .* : nouveau\.dll$/);
  });
});

describe('script de l’installateur', () => {
  const read = (name: string) => readFileSync(resolve('build', name), 'utf8');
  const main = read('installer.nsh');
  const common = read('installateur/commun.nsh');
  const setup = read('installateur/pose.nsh');
  const code = [main, common, setup].join('\n').split('\n').filter((l) => !/^\s*;/.test(l)).join('\n');

  it('aucun dossier du programme vidé en bloc : seuls le dossier temporaire, l’ancien LibreOffice et les réglages choisis le sont', () => {
    expect([...new Set(code.match(/RMDir \/r .*/g))].sort()).toEqual(['RMDir /r "$PLUGINSDIR\\$0"', 'RMDir /r "${POS_OLD_LO_DIR}"', 'RMDir /r "${POS_SETTINGS_DIR}"']);
    expect(main).toMatch(/!macro customRemoveFiles\n[\s\S]*fichiers\.txt[\s\S]*un\.posMoveOut[\s\S]*un\.posRemoveListed[\s\S]*!macroend/);
  });

  it('les versions en place sont rangées à part avant d’en effacer une seule, et leur désinstallateur n’est jamais lancé', () => {
    const prepare = setup.slice(setup.indexOf('Function posPrepare'), setup.indexOf('Function posStopChecked'));
    expect(prepare.lastIndexOf('Call posStopChecked')).toBeLessThan(prepare.indexOf('Call posSetAside'));
    expect(prepare.lastIndexOf('Call posSetAside')).toBeLessThan(prepare.indexOf('Call posDropAside'));
    expect(prepare.indexOf('Call posDropAside')).toBeLessThan(prepare.indexOf('DeleteRegKey SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}"'));
    expect(code).not.toMatch(/\bExec(Wait|Shell)?\b/);
  });

  it('aucune instruction que le NSIS d’electron-builder ignore sans le dire', () => {
    expect(code).not.toMatch(/FileReadUTF16LE|FileWriteUTF16LE|FileReadWord|FileWriteWord/);
  });

  it('chaque fenêtre a une réponse en silencieux, sauf celles des pages de l’assistant', () => {
    const pages = setup.slice(setup.indexOf('; ----- Pages de l\'assistant'), setup.indexOf('; ----- Après la copie'));
    const inPages = new Set(pages.match(/MessageBox .*/g));
    const choose = setup.slice(setup.indexOf('Function posChooseFolder'), setup.indexOf('Function posAllUsersFolder')).match(/MessageBox .*/g)!;
    for (const box of code.match(/MessageBox .*/g)!) if (!inPages.has(box) && !choose.includes(box)) expect(box).toContain('/SD ');
  });

  it('codes de sortie : les mêmes dans le guide de la DSI', () => {
    const guide = readFileSync(resolve('docs/exploitation/GUIDE_DSI.md'), 'utf8');
    const codes = [...setup.matchAll(/!define POS_EXIT_\w+ (\d)/g)].map((m) => m[1]);
    expect(codes).toEqual(['3', '4', '5', '6', '7']);
    for (const c of codes) expect(guide, `code ${c}`).toMatch(new RegExp(`^\\| ${c} \\|`, 'm'));
  });

  it('l’application est priée de se fermer avant d’être arrêtée, et un arrêt d’office se reconnaît à son code (D-1425)', () => {
    const stop = common.slice(common.indexOf('Function ${POS_UN}posStopApp'));
    const order = ['Call ${POS_UN}posAskApp', 'Call ${POS_UN}posWaitApp', 'posStopNow:'].map((s) => stop.lastIndexOf(s));
    expect(order.every((at) => at > 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // Même valeur dans les essais Windows : 0 dit « fermée d'elle-même ».
    expect(code.match(/TerminateProcess\(.*?\)/g)).toEqual(['TerminateProcess(p R7, i 1)']);
    expect(readFileSync(resolve('scripts/windows/essais-installation.ps1'), 'utf8')).toContain('$p.HasExited -and $p.ExitCode -eq 0');
  });

  it('script de stratégie de groupe du guide : la clé lue est celle qu’écrit l’installateur (D-1429)', async () => {
    const { UUID } = (await import('builder-util-runtime')) as unknown as { UUID: { v5(name: string, namespace: unknown): string; parse(text: string): unknown } };
    const target = readFileSync(resolve('node_modules/app-builder-lib/out/targets/nsis/NsisTarget.js'), 'utf8');
    const namespace = UUID.parse(/ELECTRON_BUILDER_NS_UUID = .*UUID\.parse\("([0-9a-f-]{36})"\)/.exec(target)![1]!);
    const appId = /^appId: (\S+)$/m.exec(readFileSync(resolve('electron-builder.yml'), 'utf8'))![1]!;
    const guide = readFileSync(resolve('docs/exploitation/GUIDE_DSI.md'), 'utf8');
    expect(guide).toContain(`CurrentVersion\\Uninstall\\${UUID.v5(appId, namespace)}\n`);
  });
});
