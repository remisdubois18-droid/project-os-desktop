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

  const body = (name: string) => new RegExp(`Function (?:\\$\\{POS_UN\\})?${name}\\n([\\s\\S]*?)\\nFunctionEnd`).exec(code)![1]!;
  /** Les textes de `steps` se suivent dans cet ordre dans `text`. */
  const inOrder = (text: string, steps: string[]) => {
    let at = -1;
    for (const step of steps) {
      const next = text.indexOf(step, at + 1);
      expect(next, step).toBeGreaterThan(at);
      at = next;
    }
  };

  it('aucun dossier du programme vidé en bloc : seuls les dossiers de travail, l’ancien LibreOffice et les réglages choisis le sont', () => {
    const allowed = /^RMDir \/r "(\$(INSTDIR|posPlace|posFolder)\\\$\{POS_(NEW|OLD|DONE)\}|\$posAside|\$\{POS_OLD_LO_DIR\}|\$\{POS_SETTINGS_DIR\})"/;
    expect(code.match(/RMDir \/r .*/g)!.filter((l) => !allowed.test(l))).toEqual([]);
    // Où l'ancienne version est rangée : dans son dossier, sous un nom qu'une personne ne donnerait pas, ou dans celui de l'installateur.
    expect(new Set(code.match(/StrCpy \$posAside .*/g))).toEqual(
      new Set(['StrCpy $posAside "$posFolder\\${POS_OLD}"', 'StrCpy $posAside "$PLUGINSDIR\\$0"', 'StrCpy $posAside "$INSTDIR\\${POS_NEW}"', 'StrCpy $posAside "$PLUGINSDIR\\ancien"']),
    );
    expect([...common.matchAll(/^!define POS_(?:NEW|OLD|DONE) "(.*?)"/gm)].map((m) => m[1])).toEqual(['~pos-neuf', '~pos-avant', '~pos-fini']);
    expect(setup).toMatch(/POS_ROOT_3 .*\|~pos-neuf\|~pos-avant\|~pos-fini\|"/);
    expect(main).toMatch(/!macro customRemoveFiles\n[\s\S]*fichiers\.txt[\s\S]*un\.posMoveOut[\s\S]*un\.posDropWork[\s\S]*un\.posRemoveListed[\s\S]*POS_OLD[\s\S]*un\.posDropFormer[\s\S]*tient encore ce fichier[\s\S]*!macroend/);
  });

  it('la version en place n’est touchée qu’une fois la nouvelle copiée à côté et contrôlée (D-1451)', () => {
    expect(body('posPrepare')).not.toMatch(/posSetAside|posMove|posRemoveListed|DeleteRegKey/);
    expect(body('posPrepare')).toContain('Call posStopAll');
    expect(body('posBeginCopy')).toContain('StrCpy $INSTDIR "$posTarget\\${POS_NEW}"');
    inOrder(body('posSwap'), ['Call posVerifyFiles', 'Call posNotCopied', 'Call posStopAll', 'Call posSetAsideAll', 'Call posCheckRoom', 'Call posPutBackAll', 'Call posMoveIn', 'Call posVerifyFiles', 'Call posTakeOut', 'Call posPutBackAll', 'StrCpy $posStep ""', 'InstallLocation "$INSTDIR"', 'UninstallString', 'Call posDropAside', 'DeleteRegKey HKCU']);
    // Ces trois crochets d'electron-builder existent toujours, dans cet ordre : inscription relue, copie, inscription écrite.
    const template = (name: string) => readFileSync(resolve('node_modules/app-builder-lib/templates/nsis', name), 'utf8');
    inOrder(template('installSection.nsh'), ['handleUninstallResult SHELL_CONTEXT', 'SetOutPath $INSTDIR', '!insertmacro installApplicationFiles', '!insertmacro registryAddInstallInfo', '!insertmacro customInstall']);
    inOrder(template('include/installUtil.nsh').slice(template('include/installUtil.nsh').indexOf('Function handleUninstallResult')), ['!insertmacro customUnInstallCheck\n', 'Return', '!insertmacro customUnInstallCheckCurrentUser']);
    inOrder(template('include/extractAppPackage.nsh'), ['!insertmacro decompress', '!insertmacro custom_files_post_decompression']);
    expect(template('include/extractAppPackage.nsh')).toContain('!insertmacro customFiles_x64');
    inOrder(main, ['!macro customUnInstallCheck\n  Call posBeginCopy', '!macro customFiles_x64\n  Call posCheckCopied', 'Call posSwap']);
  });

  it('le reste d’une installation coupée laisse la place : tout ce qui est rangé peut être remis (D-1451)', () => {
    // « resources » sans app.asar, ou un lien : pas reconnu en entier, mais ce que la nouvelle version y pose est rangé d'abord.
    inOrder(body('posListOld'), ['Call posListFolder', '${If} $posFolder == $INSTDIR', 'Call posListKnown', 'FileClose $posHandle']);
    // Une liste coupée par un disque plein : rien ne bouge.
    inOrder(body('posSetAside'), ['Call posListOld', '${If} $posUnlisted == ""', 'Call posMoveOut']);
    expect(code.match(/FileWrite \$posHandle/g)).toHaveLength(1);
    // Un échange coupé net : l'ancienne version revient avant qu'on efface les restes, et tout reste possible ensuite.
    inOrder(body('posPrepare'), ['Call posRestoreCut', 'Call posRestoreCut', 'Call posRestoreCut', 'Call posDropWork', 'Call posCheckSpace', 'Call posStopAll']);
    inOrder(body('posDropWork'), ['!ifndef BUILD_UNINSTALLER', '${If} ${FileExists} "$posFolder\\${POS_DONE}\\*.*"', 'RMDir /r "$posFolder\\${POS_OLD}"']);
    inOrder(body('posDropAside'), ['CreateDirectory "$posFolder\\${POS_DONE}"', 'RMDir /r "$posAside"', 'RMDir "$posFolder\\${POS_DONE}"']);
    const kinds = (name: string) => [...body(name).matchAll(/StrCpy \$0 "(compte|place|cible)"/g)].map((m) => m[1]);
    expect(kinds('posSetAsideAll')).toEqual(['compte', 'place', 'cible']);
    expect(kinds('posPutBackAll')).toEqual(kinds('posSetAsideAll'));
    expect(kinds('posSwap').sort()).toEqual(['cible', 'compte', 'place']);
    expect(kinds('posPrepare')).toEqual(['compte', 'place', 'cible']);
  });

  it('coupure pendant l’échange : l’ancienne revient, sauf si la nouvelle est entière ou si une autre version est passée (D-1451)', () => {
    // La marque « fini » suit le dernier fichier posé ; un contrôle qui échoue la retire avant de tout défaire.
    inOrder(body('posSwap'), ['Call posMoveIn', 'CreateDirectory "$INSTDIR\\${POS_DONE}"', 'Call posVerifyFiles', 'RMDir "$INSTDIR\\${POS_DONE}"', 'Call posTakeOut', 'Call posPutBackAll']);
    // Ce qui est rangé porte le numéro de sa version. Une liste illisible : rien n'est créé.
    inOrder(body('posSetAside'), ['${If} $posUnlisted == ""', '!insertmacro posMark', 'CreateDirectory "$1"', 'Call posMoveOut']);
    inOrder(body('posTidyAside'), ['${If} $posBroken == ""', '!insertmacro posMark', 'RMDir "$1"', '${EndIf}', 'RMDir "$posAside"']);
    inOrder(body('posRestoreCut'), ['${POS_DONE}', '!insertmacro posMark', '${IfNot} ${FileExists} "$1\\*.*"', 'Return', 'Call posMoveIn']);
    // Changement de dossier : l'ancien est connu avant d'être quitté, et vidé même si une coupure s'en est mêlée.
    inOrder(body('posSwap'), ['"${POS_FORMER}" $posPlace', 'InstallLocation "$INSTDIR"', 'Call posDropAside', 'Call posDropFormer']);
    inOrder(body('posPrepare'), ['Call posDropFormer', 'Call posRestoreCut', 'Call posDropWork', 'Call posCheckLeft', 'Call posDropWork', 'Call posCheckLeft']);
    expect(body('posDropFormer')).toContain('${If} $0 != $1');
    // Pour tous les comptes : dans un vrai dossier de Program Files seulement.
    inOrder(body('posDropWork'), ['posInPrograms', 'posRealPlace', 'StrCpy $R0 "0"', '${If} $R0 == "1"', 'RMDir /r']);
  });

  it('l’ancien désinstallateur n’est jamais lancé', () => {
    expect(body('posPrepare')).toContain('DeleteRegValue SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" UninstallString');
    expect(code).not.toMatch(/\bExec(Wait|Shell)?\b/);
  });

  it('désinstallation : l’option qui efface les réglages sans rien demander est retirée de la ligne de commande (D-1453)', () => {
    const option = /\$\{GetOptions\} \$R0 "(--[a-z-]+)"/.exec(readFileSync(resolve('node_modules/app-builder-lib/templates/nsis/uninstaller.nsh'), 'utf8'))![1]!;
    const strip = /!macro customUnInit\n([\s\S]*?)!macroend/.exec(code)![1]!;
    expect(strip).toContain(`$R1 == "${option}"`);
    expect([...strip.matchAll(/\b17\b/g)]).toHaveLength(2);
    expect(option).toHaveLength(17);
  });

  it('aucune instruction que le NSIS d’electron-builder ignore sans le dire', () => {
    expect(code).not.toMatch(/FileReadUTF16LE|FileWriteUTF16LE|FileReadWord|FileWriteWord/);
  });

  it('chaque fenêtre a une réponse en silencieux, sauf celles des pages de l’assistant', () => {
    const pages = setup.slice(setup.indexOf('; ----- Pages de l\'assistant'), setup.indexOf('; ----- Après la copie'));
    const inPages = new Set(pages.match(/MessageBox .*/g));
    const choose = setup.slice(setup.indexOf('Function posChooseFolder'), setup.indexOf('Function posAllUsersFolder')).match(/MessageBox .*/g)!;
    // Mise à jour lancée par l'application, et plus de programme pour dire ce qui s'est passé (D-1451).
    const alone = /\$\{POS_EXIT_COPY\}\n\s*\$\{AndIf\} \$\{isForceRun\}\n\s*(MessageBox .*)/.exec(body('posStop'))![1]!;
    for (const box of code.match(/MessageBox .*/g)!) if (box !== alone && !inPages.has(box) && !choose.includes(box)) expect(box).toContain('/SD ');
  });

  it('codes de sortie : les mêmes dans le guide de la DSI', () => {
    const guide = readFileSync(resolve('docs/exploitation/GUIDE_DSI.md'), 'utf8');
    const codes = [...setup.matchAll(/!define POS_EXIT_\w+ (\d)/g)].map((m) => m[1]);
    expect(codes).toEqual(['3', '4', '5', '6', '7', '8', '9']);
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
