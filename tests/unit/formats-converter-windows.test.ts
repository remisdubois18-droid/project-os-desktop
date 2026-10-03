/**
 * LIV-20261002-1400-L : faux convertisseur lancé sous Windows par un lanceur `.cmd` (parcours `documents-pdf.spec.ts`
 * sur l'application installée). Essais sous Linux : la ligne de `cmd.exe` est relue par un **modèle** des deux passes
 * de `cmd.exe` (échappement `^`, reprise de `%*` dans le lanceur) et du découpage des arguments de Windows
 * (`CommandLineToArgvW`). Le vrai `cmd.exe` n'est lancé que sous Windows, par la partie « vrai lancement » sur la
 * plateforme du poste (MC36-L-1, MC38-L-4) ; sous Linux, cette partie lance le script `sh` du faux convertisseur.
 */
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { PassThrough } from 'node:stream';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { batchCommandLine, converterLimits, converterProcess, convertFile, spawnPlan } from '../../src/backend/modules/documents/converter';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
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
      expect(spawnPlan(exe, args, 'win32', { SystemRoot: 'D:\\Win' })).toEqual({
        file: 'D:\\Win\\System32\\cmd.exe',
        args: ['/d', '/s', '/c', batchCommandLine(exe, args)],
        options: { windowsHide: true, detached: false, windowsVerbatimArguments: true },
      });
    }
    // Sans `SystemRoot` dans l'environnement fourni : C:\Windows, jamais le `PATH` ; la variable du processus n'est pas
    // lue (MC35-L-1). Sentinelle posée dans le processus pendant ce cas (MC36-L-3) : une lecture implicite la ferait voir
    // sur tout poste, Linux compris.
    const savedRoot = process.env['SystemRoot'];
    process.env['SystemRoot'] = 'Z:\\Sentinelle';
    try {
      expect(spawnPlan('C:\\Essai\\soffice.cmd', args, 'win32', {}).file).toBe('C:\\Windows\\System32\\cmd.exe');
    } finally {
      if (savedRoot === undefined) delete process.env['SystemRoot'];
      else process.env['SystemRoot'] = savedRoot;
    }
    for (const exe of ['C:\\Program Files\\LibreOffice\\program\\soffice.exe', 'C:\\Program Files\\LibreOffice\\program\\soffice.com', 'C:\\Essai\\soffice.cmd.exe']) {
      expect(spawnPlan(exe, args, 'win32', { SystemRoot: 'D:\\Win' })).toEqual({ file: exe, args, options: { windowsHide: true, detached: false, windowsVerbatimArguments: false } });
    }
    // Hors Windows, même un `.cmd` est lancé directement, en groupe de processus détaché (arrêt du groupe au délai).
    for (const exe of ['/usr/bin/soffice', '/tmp/soffice.cmd']) {
      expect(spawnPlan(exe, args, 'linux', {})).toEqual({ file: exe, args, options: { windowsHide: true, detached: true, windowsVerbatimArguments: false } });
    }
  });

  it('run() transmet le plan tel quel (MC35-L-2) : cmd.exe, /d /s /c, windowsVerbatimArguments, sans interpréteur `shell` ; puis vrai lancement sur la plateforme du poste (MC36-L-1)', async () => {
    const saved = { ...converterProcess };
    const calls: { file: string; args: readonly string[]; options: Record<string, unknown> }[] = [];
    const record = (file: string, args: readonly string[], options: object) => calls.push({ file, args, options: { ...options } });
    const source = join(CORPUS_DIR, 'texte', 'note.docx');
    try {
      // Windows simulé : le lancement est intercepté (aucun processus), la conversion échoue faute de fichier produit.
      converterProcess.platform = 'win32';
      converterProcess.env = { SystemRoot: 'D:\\Win' };
      converterProcess.spawn = ((file: string, args: readonly string[], options: object) => {
        record(file, args, options);
        throw new Error('lancement intercepté par l’essai');
      }) as unknown as typeof converterProcess.spawn;
      const launcher = 'C:\\Essai\\soffice.cmd';
      await expect(convertFile(launcher, source, 'pdf', 'Essai')).rejects.toMatchObject({ code: 'VALIDATION' });
      expect(calls).toHaveLength(1);
      const [win] = calls;
      expect(win!.file).toBe('D:\\Win\\System32\\cmd.exe');
      expect(win!.args.slice(0, 3)).toEqual(['/d', '/s', '/c']);
      expect(win!.args).toHaveLength(4);
      expect(win!.args[3]!.startsWith(`"C:\\Essai\\soffice.cmd ^^^"-env:UserInstallation=`)).toBe(true);
      expect(win!.options).toEqual({ windowsHide: true, detached: false, windowsVerbatimArguments: true, stdio: ['ignore', 'pipe', 'pipe'] });
      expect(win!.options['shell']).toBeUndefined();

      // Vrai lancement sur la plateforme du poste (MC36-L-1) : faux convertisseur de cette plateforme (`soffice.cmd` par
      // le vrai `cmd.exe` sous Windows, script `sh` ailleurs), environnement du processus ; options attendues : celles du
      // plan pour ce poste.
      const plat = process.platform;
      converterProcess.platform = plat;
      converterProcess.env = process.env;
      converterProcess.spawn = ((file: string, args: readonly string[], options: object) => {
        record(file, args, options);
        return saved.spawn(file, args as string[], options);
      }) as unknown as typeof converterProcess.spawn;
      const fake = writeFakeConverter(mkdtempSync(join(dir, 'run-')), plat);
      const pdf = await convertFile(fake, source, 'pdf', 'Essai');
      expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
      const real = calls[1]!;
      const expected = spawnPlan(fake, [], plat, process.env);
      expect(real.file).toBe(expected.file);
      if (plat === 'win32') expect(real.args.slice(0, 3)).toEqual(['/d', '/s', '/c']);
      else expect(real.args).toContain('--convert-to');
      expect(real.options).toEqual({ ...expected.options, stdio: ['ignore', 'pipe', 'pipe'] });
    } finally {
      Object.assign(converterProcess, saved);
    }
  });

  it('production : plateforme, environnement (process.env lui-même) et lancement du processus (MC36-L-3)', () => {
    expect(converterProcess.platform).toBe(process.platform);
    expect(converterProcess.env).toBe(process.env);
    expect(converterProcess.spawn).toBe(spawn);
  });

  it('arrêt au délai sous Windows simulé (MC36-L-5) : taskkill par son chemin absolu, /pid /T /F, sans interpréteur', async () => {
    const saved = { ...converterProcess };
    const calls: { file: string; args: readonly string[]; options: Record<string, unknown> }[] = [];
    // Convertisseur simulé qui ne se termine pas ; il se ferme quand `taskkill` est lancé.
    const child = Object.assign(new EventEmitter(), { pid: 4242, stdout: new PassThrough(), stderr: new PassThrough(), kill: () => true });
    try {
      converterProcess.platform = 'win32';
      converterProcess.env = { SystemRoot: 'D:\\Win' };
      converterProcess.spawn = ((file: string, args: readonly string[], options: object) => {
        calls.push({ file, args, options: { ...options } });
        if (calls.length === 1) return child;
        setImmediate(() => child.emit('close', null));
        return new EventEmitter();
      }) as unknown as typeof converterProcess.spawn;
      converterLimits.timeoutMs = 50;
      await expect(convertFile('C:\\Program Files\\LibreOffice\\program\\soffice.exe', join(CORPUS_DIR, 'texte', 'note.docx'), 'pdf', 'Essai')).rejects.toMatchObject({
        code: 'INTERNAL',
        message: expect.stringContaining('elle a été arrêtée'),
      });
      expect(calls).toHaveLength(2);
      expect(calls[1]).toEqual({ file: 'D:\\Win\\System32\\taskkill.exe', args: ['/pid', '4242', '/T', '/F'], options: { windowsHide: true, stdio: 'ignore' } });
    } finally {
      converterLimits.timeoutMs = 120_000;
      Object.assign(converterProcess, saved);
    }
  });
});
