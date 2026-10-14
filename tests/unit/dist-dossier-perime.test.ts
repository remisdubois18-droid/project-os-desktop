/**
 * MC26-COORD-P-13 : `dist:linux` et `dist:win` suppriment le dossier dépaqueté (`release/*-unpacked`) après la
 * construction de l'application et avant electron-builder, pour que l'inspection (`check-package.mjs`) ne lise jamais
 * celui d'une construction précédente (MC26-COORD-P-3). PKG-1 (revue PKG) : `dist:win` retire aussi l'installateur et
 * son `.blockmap` avant electron-builder et à toute sortie non nulle après son début (échec d'electron-builder après
 * l'écriture de l'installateur, ou paquet refusé) : aucun installateur non inspecté ne reste dans `release/`.
 * Sans construction, sans réseau, sans Electron :
 *   1. séquences des deux scripts (`distLinux`, `distWin`) jouées avec des effets factices sur un disque simulé ;
 *   2. scripts réels lancés par `node`, outils factices seuls dans le PATH (POSIX) : câblage des vrais effets ;
 *   3. import des scripts sans effet, point d'entrée reconnu même par un lien ou une jonction.
 */
import type * as ChildProcess from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isEntryPoint } from '../../scripts/check-package.mjs';
import { OUT, distLinux } from '../../scripts/dist-linux.mjs';
import { UNPACKED, distWin } from '../../scripts/dist-win.mjs';

// Aucun processus réel lancé par les scripts importés ici : une garde de point d'entrée cassée lancerait sinon une vraie
// construction à l'import (le fichier échoue alors au chargement). Les essais en ligne de commande prennent le module réel.
vi.mock('node:child_process', () => ({
  spawnSync: () => {
    throw new Error('processus réel lancé par un script importé dans le test');
  },
}));
const { spawnSync } = await vi.importActual<typeof ChildProcess>('node:child_process');

const root = realpathSync(join(__dirname, '..', '..'));
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'dist-perime-'));
  dirs.push(d);
  return d;
};

type Status = { status: number | null };
type RmOptions = { recursive?: boolean; force?: boolean };

/**
 * Disque simulé (chemins de fichiers) et journal des appels. `rm` retire un fichier, ou un dossier avec `recursive` ;
 * electron-builder factice note le disque qu'il trouve, écrit un paquet neuf dans `directories.output` et sort en 0 ;
 * avec `builder`, il sort avec ce statut sans rien écrire, ou après avoir écrit si `writes` (PKG-1). L'inspection factice
 * refuse, comme la vraie, un dossier sans `resources/app.asar` et note ce qu'elle a lu.
 */
function scene(initial: string[], opts: { builder?: Status; writes?: boolean; check?: Status; build?: Status } = {}) {
  const disk = new Set(initial);
  const calls: string[] = [];
  const inspected: string[][] = [];
  const atBuilder: string[][] = [];
  const under = (dir: string) => [...disk].filter((f) => f.startsWith(`${dir}/`)).map((f) => f.slice(dir.length + 1)).sort();
  const rm = ((path: string, o?: RmOptions) => {
    calls.push(`rm ${path} ${JSON.stringify(o)}`);
    for (const f of [...disk]) if (f === path || (o?.recursive && f.startsWith(`${path}/`))) disk.delete(f);
  }) as unknown as typeof rmSync;
  const run = (cmd: string, args: string[]): Status => {
    calls.push([cmd, ...args].join(' '));
    const all = [cmd, ...args];
    const eb = all.indexOf('electron-builder');
    if (eb >= 0) {
      atBuilder.push([...disk].sort());
      if (opts.builder && !opts.writes) return opts.builder;
      const out = all.find((a) => a.startsWith('-c.directories.output='))?.split('=')[1] ?? 'release';
      const win = all.includes('--win');
      disk.add(`${out}/${win ? 'win' : 'linux'}-unpacked/resources/app.asar`);
      disk.add(`${out}/${win ? 'win' : 'linux'}-unpacked/neuf`);
      if (win) for (const f of ['Project-OS-Setup-9.9.9.exe', 'Project-OS-Setup-9.9.9.exe.blockmap']) disk.add(`${out}/${f}`);
      return opts.builder ?? { status: 0 };
    }
    if (args[0] === 'scripts/check-package.mjs') {
      const seen = under(args[1] ?? '');
      inspected.push(seen);
      if (!seen.includes('resources/app.asar')) return { status: 1 };
      return opts.check ?? { status: 0 };
    }
    return opts.build ?? { status: 0 };
  };
  return { disk, calls, inspected, atBuilder, rm, run };
}

const STALE_LINUX = [`${OUT}/resources/app.asar`, `${OUT}/perime`];
const STALE_WIN = [`${UNPACKED}/resources/app.asar`, `${UNPACKED}/perime`];
const RM_DIR = '{"recursive":true,"force":true}';
const SETUP = ['release/Project-OS-Setup-9.9.9.exe', 'release/Project-OS-Setup-9.9.9.exe.blockmap'];
const RM_SETUP = SETUP.map((f) => `rm ${f} {"force":true}`);
const setupOn = (disk: Iterable<string>) => [...disk].filter((p) => p.includes('Setup')).sort();
const REFUS = 'Installateur retiré : le paquet a été refusé par l’inspection.';
const echec = (cause: string) =>
  `Installateur retiré : electron-builder a échoué (${cause}) ; ${SETUP[0]} et son .blockmap, s’ils ont été écrits, ne sont pas conservés car ils n’ont pas été inspectés.`;

describe('MC26-COORD-P-13 : dist:linux supprime le dossier dépaqueté avant electron-builder', () => {
  it('construction ordinaire : seul le paquet neuf est inspecté, dossier périmé supprimé avant electron-builder', () => {
    const s = scene(STALE_LINUX);
    expect(distLinux([], s)).toBe(0);
    expect(s.calls).toEqual([
      'node scripts/build.mjs',
      `rm release/linux-unpacked ${RM_DIR}`,
      'npx electron-builder --linux dir --publish never',
      'node scripts/check-package.mjs release/linux-unpacked',
    ]);
    expect(s.inspected).toEqual([['neuf', 'resources/app.asar']]);
  });

  it('scénario P-3 : paquet construit ailleurs (-c.directories.output), l’ancien dossier n’est pas inspecté : refus', () => {
    const s = scene(STALE_LINUX);
    expect(distLinux(['-c.directories.output=release-autre'], s)).toBe(1);
    expect(s.calls[2]).toBe('npx electron-builder --linux dir --publish never -c.directories.output=release-autre');
    expect(s.inspected).toEqual([[]]);
    expect([...s.disk]).toEqual(['release-autre/linux-unpacked/resources/app.asar', 'release-autre/linux-unpacked/neuf']);
  });

  it('échecs : code de sortie rendu, étapes suivantes non lancées (signal : 1)', () => {
    const build = scene(STALE_LINUX, { build: { status: 2 } });
    expect(distLinux([], build)).toBe(2);
    expect(build.calls).toEqual(['node scripts/build.mjs']);
    const builder = scene(STALE_LINUX, { builder: { status: null } });
    expect(distLinux([], builder)).toBe(1);
    expect(builder.calls).toEqual(['node scripts/build.mjs', `rm release/linux-unpacked ${RM_DIR}`, 'npx electron-builder --linux dir --publish never']);
  });
});

describe('MC26-COORD-P-13, PKG-1 : dist:win supprime le dossier dépaqueté et l’installateur avant electron-builder, retire l’installateur non inspecté', () => {
  const fx = (s: ReturnType<typeof scene>, over: Partial<Parameters<typeof distWin>[0]> = {}) => {
    const errors: string[] = [];
    const envs: NodeJS.ProcessEnv[] = [];
    const base = {
      run: (cmd: string, args: string[], env?: NodeJS.ProcessEnv) => {
        if (env) envs.push(env);
        return s.run(cmd, args);
      },
      probe: (cmd: string, args: string[]) => {
        s.calls.push(`sonde ${[cmd, ...args].join(' ')}`);
        return { status: 0 };
      },
      rm: s.rm,
      readFile: (path: string) => {
        expect(path).toBe('package.json');
        return JSON.stringify({ version: '9.9.9' });
      },
      error: (m: string) => errors.push(m),
      platform: 'linux' as NodeJS.Platform,
      env: { FOO: 'bar' } as NodeJS.ProcessEnv,
    };
    return { args: { ...base, ...over }, errors, envs };
  };

  it('Linux sans écran : dossier périmé supprimé avant Wine et electron-builder (xvfb-run), seul le paquet neuf est inspecté', () => {
    const s = scene(STALE_WIN);
    const f = fx(s);
    expect(distWin(f.args)).toBe(0);
    expect(s.calls).toEqual([
      'node scripts/build.mjs',
      `rm release/win-unpacked ${RM_DIR}`,
      ...RM_SETUP,
      'sonde wine --version',
      'xvfb-run -a npx electron-builder --win nsis --publish never',
      'node scripts/check-package.mjs release/win-unpacked',
    ]);
    expect(s.inspected).toEqual([['neuf', 'resources/app.asar']]);
    expect(f.envs).toEqual([{ FOO: 'bar', USE_SYSTEM_WINE: 'true', WINEDEBUG: '-all' }]);
    expect(f.args.env).toEqual({ FOO: 'bar' });
    expect(s.disk.has('release/Project-OS-Setup-9.9.9.exe')).toBe(true);
    expect(f.errors).toEqual([]);
  });

  it('version déjà remise (0.8.0) : refus avant toute construction, rien lancé ni retiré (MC38-K36-6)', () => {
    const s = scene(STALE_WIN);
    const f = fx(s, { readFile: () => JSON.stringify({ version: '0.8.0' }) });
    expect(distWin(f.args)).toBe(1);
    expect(s.calls).toEqual([]);
    expect(f.errors).toEqual(['Version 0.8.0 déjà remise sous forme d\'installateur : montez la version (package.json) avant de construire.']);
  });

  it('version courante du dépôt : jamais une version déjà remise', async () => {
    const { DISTRIBUTED_VERSIONS } = await import('../../scripts/distributed-versions.mjs');
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
    expect(DISTRIBUTED_VERSIONS).not.toContain(pkg.version);
  });

  it('paquet refusé par l’inspection : installateur et .blockmap retirés, sortie 1 (MC26-COORD-P-6)', () => {
    const s = scene(STALE_WIN, { check: { status: 1 } });
    const f = fx(s);
    expect(distWin(f.args)).toBe(1);
    expect(s.calls.slice(-2)).toEqual(RM_SETUP);
    expect(setupOn(s.disk)).toEqual([]);
    expect(f.errors).toEqual([REFUS]);
  });

  it('installateur d’une construction précédente retiré avant Wine et electron-builder : electron-builder ne le trouve pas (PKG-1)', () => {
    const s = scene([...STALE_WIN, ...SETUP, 'release/Project-OS-Setup-9.9.8.exe']);
    const f = fx(s);
    expect(distWin(f.args)).toBe(0);
    expect(s.calls.slice(0, 5)).toEqual(['node scripts/build.mjs', `rm release/win-unpacked ${RM_DIR}`, ...RM_SETUP, 'sonde wine --version']);
    expect(s.atBuilder).toEqual([['release/Project-OS-Setup-9.9.8.exe']]);
    expect(setupOn(s.disk)).toEqual(['release/Project-OS-Setup-9.9.8.exe', ...SETUP]);
    expect(f.errors).toEqual([]);

    // electron-builder échoue sans rien écrire : l'installateur précédent ne reste pas non plus.
    const early = scene([...STALE_WIN, ...SETUP], { builder: { status: 3 } });
    const fe = fx(early);
    expect(distWin(fe.args)).toBe(3);
    expect(early.atBuilder).toEqual([[]]);
    expect(setupOn(early.disk)).toEqual([]);
    expect(fe.errors).toEqual([echec('code 3')]);
  });

  it('electron-builder écrit l’installateur puis échoue : sortie rendue, installateur et .blockmap retirés, inspection non lancée (PKG-1)', () => {
    for (const [status, code, cause] of [
      [1, 1, 'code 1'],
      [7, 7, 'code 7'],
      [null, 1, 'processus interrompu ou non lancé'],
    ] as const) {
      const s = scene(STALE_WIN, { builder: { status }, writes: true });
      const f = fx(s);
      expect(distWin(f.args), String(status)).toBe(code);
      expect(s.calls.slice(-3)).toEqual(['xvfb-run -a npx electron-builder --win nsis --publish never', ...RM_SETUP]);
      expect(s.inspected).toEqual([]);
      expect(setupOn(s.disk)).toEqual([]);
      expect(f.errors).toEqual([echec(cause)]);
      expect(f.errors[0]).not.toBe(REFUS);
    }
  });

  it('Windows, ou Linux avec écran : electron-builder direct ; Wine absent : arrêt avant electron-builder', () => {
    const win = scene(STALE_WIN);
    const fw = fx(win, { platform: 'win32' });
    expect(distWin(fw.args)).toBe(0);
    expect(win.calls).toEqual(['node scripts/build.mjs', `rm release/win-unpacked ${RM_DIR}`, ...RM_SETUP, 'npx electron-builder --win nsis --publish never', 'node scripts/check-package.mjs release/win-unpacked']);
    expect(fw.envs).toEqual([{ FOO: 'bar' }]);

    const display = scene(STALE_WIN);
    const fd = fx(display, { env: { DISPLAY: ':0' } });
    expect(distWin(fd.args)).toBe(0);
    expect(display.calls[5]).toBe('npx electron-builder --win nsis --publish never');

    const noWine = scene(STALE_WIN);
    const fn = fx(noWine, { probe: () => ({ status: null }) });
    expect(distWin(fn.args)).toBe(1);
    expect(noWine.calls).toEqual(['node scripts/build.mjs', `rm release/win-unpacked ${RM_DIR}`, ...RM_SETUP]);
    expect(fn.errors[0]).toMatch(/^Wine est introuvable/);
  });

  it('installateur retiré (avant electron-builder, après son échec, après un refus) = celui que produit la configuration effective (MC26-COORD-P-14, en partie)', async () => {
    // Chargeur d'electron-builder lui-même (comme le test de configuration de L) : `electron-builder.yml` ou clé `build`.
    const { getConfig } = await import('app-builder-lib/out/util/config/config');
    const config = (await getConfig(root, null, null)) as unknown as { directories?: { output?: string }; nsis?: { artifactName?: string } };
    const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
    const name = (config.nsis?.artifactName ?? '').replaceAll('${version}', version).replaceAll('${ext}', 'exe');
    const produced = `${config.directories?.output}/${name}`;
    const rmProduced = [`rm ${produced} {"force":true}`, `rm ${produced}.blockmap {"force":true}`];
    const readFile = (path: string) => readFileSync(join(root, path), 'utf8');
    const s = scene(STALE_WIN, { check: { status: 1 } });
    const f = fx(s, { readFile });
    expect(distWin(f.args)).toBe(1);
    expect(s.calls.slice(2, 4)).toEqual(rmProduced);
    expect(s.calls.slice(-2)).toEqual(rmProduced);
    const failed = scene(STALE_WIN, { builder: { status: 1 }, writes: true });
    const ff = fx(failed, { readFile });
    expect(distWin(ff.args)).toBe(1);
    expect(failed.calls.slice(2, 4)).toEqual(rmProduced);
    expect(failed.calls.slice(-2)).toEqual(rmProduced);
    expect(ff.errors[0]).toContain(`; ${produced} et son .blockmap`);
  });
});

/** Variables du processus, sans PATH (toutes casses) ni DISPLAY : seuls les outils factices sont trouvables. */
function isolatedEnv(bin: string, extra: Record<string, string>): NodeJS.ProcessEnv {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !['PATH', 'DISPLAY'].includes(k.toUpperCase())));
  return { ...env, PATH: bin, ...extra };
}

describe('MC26-COORD-P-13 : points d’entrée', () => {
  it('importer les scripts ne lance rien : ni construction, ni suppression, ni inspection', () => {
    const work = tmp();
    const bin = join(work, 'bin-vide');
    mkdirSync(bin);
    for (const p of [...STALE_LINUX, ...STALE_WIN]) {
      mkdirSync(join(work, p, '..'), { recursive: true });
      writeFileSync(join(work, p), 'ancien');
    }
    const importer = join(work, 'importe.mjs');
    const url = (f: string) => JSON.stringify(pathToFileURL(join(root, 'scripts', f)).href);
    writeFileSync(
      importer,
      `const l = await import(${url('dist-linux.mjs')});\nconst w = await import(${url('dist-win.mjs')});\nconst c = await import(${url('check-package.mjs')});\n` +
        `console.log(JSON.stringify([Object.keys(l).sort(), Object.keys(w).sort(), typeof c.isEntryPoint]));\n`,
    );
    const r = spawnSync(process.execPath, [importer], { cwd: work, env: isolatedEnv(bin, {}), encoding: 'utf8' });
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual([['OUT', 'distLinux'], ['UNPACKED', 'distWin'], 'function']);
    for (const p of [...STALE_LINUX, ...STALE_WIN]) expect(existsSync(join(work, p)), p).toBe(true);
  });

  it('point d’entrée appelé par un lien ou une jonction : reconnu (l’inspection ne sort plus en 0 sans rien lire)', () => {
    const t = tmp();
    const link = join(t, 'scripts-lien');
    symlinkSync(join(root, 'scripts'), link, 'junction');
    const self = pathToFileURL(join(root, 'scripts', 'check-package.mjs')).href;
    expect(isEntryPoint(self, join(root, 'scripts', 'check-package.mjs'))).toBe(true);
    expect(isEntryPoint(self, join(link, 'check-package.mjs'))).toBe(true);
    expect(isEntryPoint(self, join(link, 'dist-linux.mjs'))).toBe(false);
    expect(isEntryPoint(self, join(t, 'absent.mjs'))).toBe(false);
    expect(isEntryPoint(self, '')).toBe(false);
    const r = spawnSync(process.execPath, [join(link, 'check-package.mjs'), join(t, 'absent')], { encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('resources/app.asar absent');
  });
});

/**
 * Outils factices (`node`, `npx`, `wine`, `xvfb-run`) : notent leur appel et ce qu'ils voient sur le disque ;
 * electron-builder factice sort avec `FAKE_BUILDER` après avoir écrit le paquet et l'installateur (PKG-1).
 */
const FAKE = `import { appendFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
const [tool, ...args] = process.argv.slice(2);
const list = (d) => (existsSync(d) ? readdirSync(d, { recursive: true }).map(String).sort() : null);
const call = { tool, args, USE_SYSTEM_WINE: process.env.USE_SYSTEM_WINE ?? null, WINEDEBUG: process.env.WINEDEBUG ?? null };
let status = 0;
if (args.includes('electron-builder')) {
  call.before = { linux: list('release/linux-unpacked'), win: list('release/win-unpacked') };
  call.release = list('release');
  const out = args.find((a) => a.startsWith('-c.directories.output='))?.split('=')[1] ?? 'release';
  const win = args.includes('--win');
  const dir = out + (win ? '/win-unpacked' : '/linux-unpacked');
  mkdirSync(dir + '/resources', { recursive: true });
  writeFileSync(dir + '/resources/app.asar', 'neuf');
  if (win) for (const f of ['Project-OS-Setup-9.9.9.exe', 'Project-OS-Setup-9.9.9.exe.blockmap']) writeFileSync(out + '/' + f, 'neuf');
  status = Number(process.env.FAKE_BUILDER ?? 0);
} else if (tool === 'node' && args[0] === 'scripts/check-package.mjs') {
  call.inspected = list(args[1]);
  status = call.inspected?.includes('resources/app.asar') ? Number(process.env.FAKE_CHECK ?? 0) : 1;
}
appendFileSync(process.env.FAKE_LOG, JSON.stringify(call) + '\\n');
process.exit(status);
`;

describe.skipIf(process.platform === 'win32')('MC26-COORD-P-13 : scripts réels, outils factices seuls dans le PATH (POSIX)', () => {
  const sh = (s: string) => `'${s.replaceAll("'", "'\\''")}'`;
  function setup(stale: string[], pkg?: object) {
    const t = tmp();
    const work = join(t, 'travail');
    const bin = join(t, 'bin');
    mkdirSync(work);
    mkdirSync(bin);
    writeFileSync(join(t, 'factice.mjs'), FAKE);
    for (const tool of ['node', 'npx', 'wine', 'xvfb-run']) {
      writeFileSync(join(bin, tool), `#!/bin/sh\nexec ${sh(process.execPath)} ${sh(join(t, 'factice.mjs'))} ${tool} "$@"\n`, { mode: 0o755 });
    }
    for (const p of stale) {
      mkdirSync(join(work, p, '..'), { recursive: true });
      writeFileSync(join(work, p), 'ancien');
    }
    if (pkg) writeFileSync(join(work, 'package.json'), JSON.stringify(pkg));
    const log = join(t, 'appels.jsonl');
    const exec = (script: string, args: string[], extra: Record<string, string> = {}) => {
      const r = spawnSync(process.execPath, [join(root, 'scripts', script), ...args], { cwd: work, env: isolatedEnv(bin, { FAKE_LOG: log, ...extra }), encoding: 'utf8' });
      const calls = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>) : [];
      rmSync(log, { force: true });
      return { ...r, calls };
    };
    return { work, exec };
  }

  it('dist-linux.mjs : dossier périmé supprimé avant electron-builder ; scénario P-3 refusé, construction ordinaire acceptée', () => {
    const { work, exec } = setup(STALE_LINUX);
    const p3 = exec('dist-linux.mjs', ['-c.directories.output=release-autre']);
    expect(p3.status).toBe(1);
    expect(p3.calls.map((c) => [c['tool'], ...(c['args'] as string[])].join(' '))).toEqual([
      'node scripts/build.mjs',
      'npx electron-builder --linux dir --publish never -c.directories.output=release-autre',
      'node scripts/check-package.mjs release/linux-unpacked',
    ]);
    expect(p3.calls[1]?.['before']).toEqual({ linux: null, win: null });
    expect(p3.calls[2]?.['inspected']).toBeNull();

    mkdirSync(join(work, OUT), { recursive: true });
    writeFileSync(join(work, OUT, 'perime'), 'ancien');
    const ok = exec('dist-linux.mjs', []);
    expect(ok.status).toBe(0);
    expect(ok.calls[1]?.['before']).toEqual({ linux: null, win: null });
    expect(ok.calls[2]?.['inspected']).toEqual(['resources', 'resources/app.asar']);
  });

  it('dist-win.mjs : dossier périmé supprimé avant Wine et electron-builder ; paquet refusé : installateur et .blockmap retirés', () => {
    const { work, exec } = setup(STALE_WIN, { version: '9.9.9' });
    const r = exec('dist-win.mjs', [], { FAKE_CHECK: '1' });
    expect(r.status).toBe(1);
    expect(r.calls.map((c) => [c['tool'], ...(c['args'] as string[])].join(' '))).toEqual([
      'node scripts/build.mjs',
      'wine --version',
      'xvfb-run -a npx electron-builder --win nsis --publish never',
      'node scripts/check-package.mjs release/win-unpacked',
    ]);
    expect(r.calls[2]).toMatchObject({ before: { linux: null, win: null }, USE_SYSTEM_WINE: 'true', WINEDEBUG: '-all' });
    expect(r.calls[3]?.['inspected']).toEqual(['resources', 'resources/app.asar']);
    expect(readdirSync(join(work, 'release')).sort()).toEqual(['win-unpacked']);
    expect(r.stderr).toContain('Installateur retiré');
  });

  it('dist-win.mjs : installateur précédent retiré avant electron-builder ; electron-builder écrit l’installateur puis sort en 1 : sortie 1, rien ne reste (PKG-1)', () => {
    const { work, exec } = setup([...STALE_WIN, ...SETUP], { version: '9.9.9' });
    const r = exec('dist-win.mjs', [], { FAKE_BUILDER: '1' });
    expect(r.status).toBe(1);
    expect(r.calls.map((c) => [c['tool'], ...(c['args'] as string[])].join(' '))).toEqual([
      'node scripts/build.mjs',
      'wine --version',
      'xvfb-run -a npx electron-builder --win nsis --publish never',
    ]);
    expect(r.calls[2]?.['release']).toEqual([]);
    expect(readdirSync(join(work, 'release')).sort()).toEqual(['win-unpacked']);
    expect(r.stderr.trim()).toBe(echec('code 1'));
  });
});
