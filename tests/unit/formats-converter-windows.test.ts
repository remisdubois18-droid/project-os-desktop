/**
 * LIV-20261002-1400-L : faux convertisseur lancé sous Windows par un lanceur `.cmd` (parcours `documents-pdf.spec.ts`
 * sur l'application installée). Essais sous Linux : la ligne de `cmd.exe` est relue par un **modèle** des deux passes
 * de `cmd.exe` (échappement `^`, reprise de `%*` dans le lanceur) et du découpage des arguments de Windows
 * (`CommandLineToArgvW`) ; le vrai `cmd.exe` n'est pas lancé ici (recette Windows, section F du prompt).
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { batchCommandLine, spawnPlan } from '../../src/backend/modules/documents/converter';
import { windowsLauncher, writeFakeConverter } from '../fixtures/formats/fake-converter';

const dir = mkdtempSync(join(tmpdir(), 'formats-converter-windows-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** Caractères que `cmd.exe` interprète (variables, guillemets, redirections, enchaînements, groupes). */
const META = /[%!"<>&|()]/;

/**
 * Une passe de `cmd.exe` : `^x` donne `x` ; un caractère interprété non échappé est refusé par l'essai (les espaces
 * non échappés séparent les arguments).
 */
function cmdPass(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '^') out += s[++i] ?? '';
    else if (META.test(s[i]!)) throw new Error(`métacaractère non échappé « ${s[i]} » à la position ${i} : ${s}`);
    else out += s[i];
  }
  return out;
}

/** Découpage des arguments d'un programme Windows (règles de `CommandLineToArgvW`). */
function argvOf(line: string): string[] {
  const args: string[] = [];
  let cur = '';
  let inArg = false;
  let quoted = false;
  for (let i = 0; i < line.length; ) {
    const c = line[i]!;
    if (c === '\\') {
      let n = 0;
      while (line[i] === '\\') (n++, i++);
      if (line[i] === '"') {
        cur += '\\'.repeat(Math.floor(n / 2));
        if (n % 2) cur += '"';
        else quoted = !quoted;
        i++;
      } else cur += '\\'.repeat(n);
      inArg = true;
    } else if (c === '"') {
      quoted = !quoted;
      inArg = true;
      i++;
    } else if ((c === ' ' || c === '\t') && !quoted) {
      if (inArg) args.push(cur);
      cur = '';
      inArg = false;
      i++;
    } else {
      cur += c;
      inArg = true;
      i++;
    }
  }
  if (inArg) args.push(cur);
  return args;
}

describe('lanceur .cmd sous Windows (LIV-20261002-1400-L)', () => {
  it('ligne de cmd.exe : chaque argument arrive intact au programme appelé par le lanceur, rien n’est interprété (modèle)', () => {
    const file = 'C:\\Program Files (x86)\\Essai & co\\soffice.cmd';
    const args = [
      '-env:UserInstallation=file:///C:/Users/Jos%C3%A9/AppData/Local/Temp/project-os-conversion-a&b/profil',
      '--headless',
      '--convert-to',
      'pdf',
      '--outdir',
      'C:\\Temp\\un dossier\\sortie\\',
      'C:\\x\\"entre guillemets"\\y',
      '100%PATH%',
      'a^b|c<d>e;f,g',
      '!USERNAME!',
      '',
      'fin\\\\',
      'trois\\\\\\"avant guillemet',
      '\\\\\\',
    ];
    const line = batchCommandLine(file, args);
    expect(line.startsWith('"') && line.endsWith('"')).toBe(true);
    // `/s /c` : guillemets extérieurs retirés ; puis le nom du lanceur, échappé, et un espace.
    const inner = line.slice(1, -1);
    const name = file.replace(/([()\][%!^"`<>&|;, *?])/g, '^$1');
    expect(inner.startsWith(`${name} `)).toBe(true);
    expect(cmdPass(name)).toBe(file);
    // Passe 1 (cmd.exe /c) donne le texte de `%*` ; passe 2 (ligne du lanceur) ; puis découpage par le programme.
    const rest = inner.slice(name.length + 1);
    expect(argvOf(cmdPass(cmdPass(rest)))).toEqual(args);
  });

  it('faux convertisseur : soffice.cmd sous win32 (Node des essais, script voisin, arguments transmis) ; Linux inchangé', () => {
    const win = writeFakeConverter(mkdtempSync(join(dir, 'w-')), 'win32');
    expect(win.endsWith('soffice.cmd')).toBe(true);
    expect(readFileSync(win, 'utf8')).toBe(windowsLauncher(process.execPath));
    // Valeur fixée (MC33-L-2) : les `%` du chemin de Node sont doublés, jamais lus comme une variable.
    expect(windowsLauncher('C:\\Outils\\100%NODE%\\node.exe')).toBe('@echo off\r\n"C:\\Outils\\100%%NODE%%\\node.exe" "%~dp0faux-soffice.cjs" %*\r\n');
    const linux = writeFakeConverter(mkdtempSync(join(dir, 'l-')), 'linux');
    expect(linux.endsWith('soffice')).toBe(true);
    expect(readFileSync(linux, 'utf8')).toMatch(/^#!\/bin\/sh\nexec ".+" ".+faux-soffice\.cjs" "\$@"\n$/u);
  });

  it('plan de lancement (MC33-L-1) : .cmd/.bat sous win32 par cmd.exe absolu, /d /s /c, ligne passée telle quelle ; tout autre cas inchangé', () => {
    const args = ['--convert-to', 'pdf', 'C:\\Temp\\a&b\\source.docx'];
    for (const exe of ['C:\\Essai\\soffice.cmd', 'C:\\Essai\\SOFFICE.CMD', 'C:\\Essai\\soffice.bat', 'C:\\Essai\\soffice.Bat']) {
      expect(spawnPlan(exe, args, 'win32', 'D:\\Win')).toEqual({
        file: 'D:\\Win\\System32\\cmd.exe',
        args: ['/d', '/s', '/c', batchCommandLine(exe, args)],
        options: { windowsHide: true, detached: false, windowsVerbatimArguments: true },
      });
    }
    // Sans `SystemRoot` : C:\Windows, jamais le `PATH`.
    expect(spawnPlan('C:\\Essai\\soffice.cmd', args, 'win32', undefined).file).toBe('C:\\Windows\\System32\\cmd.exe');
    for (const exe of ['C:\\Program Files\\LibreOffice\\program\\soffice.exe', 'C:\\Program Files\\LibreOffice\\program\\soffice.com', 'C:\\Essai\\soffice.cmd.exe']) {
      expect(spawnPlan(exe, args, 'win32', 'D:\\Win')).toEqual({ file: exe, args, options: { windowsHide: true, detached: false, windowsVerbatimArguments: false } });
    }
    // Hors Windows, même un `.cmd` est lancé directement, en groupe de processus détaché (arrêt du groupe au délai).
    for (const exe of ['/usr/bin/soffice', '/tmp/soffice.cmd']) {
      expect(spawnPlan(exe, args, 'linux')).toEqual({ file: exe, args, options: { windowsHide: true, detached: true, windowsVerbatimArguments: false } });
    }
  });
});
