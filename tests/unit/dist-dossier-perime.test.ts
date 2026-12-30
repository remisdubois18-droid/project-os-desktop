/**
 * MC26-COORD-P-13 : `dist:linux` et `dist:win` suppriment le dossier dépaqueté (`release/*-unpacked`) après la
 * construction de l'application et avant electron-builder, pour que l'inspection (`check-package.mjs`) ne lise jamais
 * celui d'une construction précédente (MC26-COORD-P-3). PKG-1 (revue PKG) : `dist:win` retire aussi l'installateur et
 * son `.blockmap` avant electron-builder et à toute sortie non nulle après son début (échec d'electron-builder après
 * l'écriture de l'installateur, ou paquet refusé) : aucun installateur non inspecté ne reste dans `release/`. Issue #8
 * (PR #14 portée à la main) : exception d'un effet, résultat douteux, retrait refusé ou version invalide : échec fermé.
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
function scene(initial: string[], opts: { builder?: Status; writes?: boolean; check?: Status; installer?: Status; build?: Status } = {}) {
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
    // Intérieur de l'installateur (RGL-06) : relu après le paquet, s'il est là.
    if (args[0] === 'scripts/check-installer.mjs') return disk.has(args[1] ?? '') ? (opts.installer ?? { status: 0 }) : { status: 1 };
    return opts.build ?? { status: 0 };
  };
  const copy = (from: string, to: string) => {
    calls.push(`copie ${from} ${to}`);
    disk.add(to);
  };
  return { disk, calls, inspected, atBuilder, rm, run, copy };
}

const STALE_LINUX = [`${OUT}/resources/app.asar`, `${OUT}/perime`];
const STALE_WIN = [`${UNPACKED}/resources/app.asar`, `${UNPACKED}/perime`];
const RM_DIR = '{"recursive":true,"force":true}';
/** Installateur, son `.blockmap` et sa liste de composants (EFC-06) : posés et retirés ensemble. */
const SETUP = ['release/Project-OS-Setup-9.9.9.exe', 'release/Project-OS-Setup-9.9.9.exe.blockmap', 'release/Project-OS-Setup-9.9.9.cdx.json'] as const;
const COPY = `copie release/win-unpacked/resources/composants.cdx.json ${SETUP[2]}`;
const CHECK_SETUP = `node scripts/check-installer.mjs ${SETUP[0]}`;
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
      copy: s.copy,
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
      CHECK_SETUP,
      COPY,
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
    expect(s.calls.slice(-RM_SETUP.length)).toEqual(RM_SETUP);
    expect(setupOn(s.disk)).toEqual([]);
    expect(f.errors).toEqual([REFUS]);
  });

  it('contenu de l’installateur refusé, ou contrôle interrompu (RGL-06) : installateur et .blockmap retirés, sortie 1', () => {
    for (const installer of [{ status: 1 }, { status: 0, signal: 'SIGKILL' }] as Status[]) {
      const s = scene(STALE_WIN, { installer });
      const f = fx(s);
      expect(distWin(f.args)).toBe(1);
      expect(s.calls.slice(-1 - RM_SETUP.length)).toEqual([CHECK_SETUP, ...RM_SETUP]);
      expect(setupOn(s.disk)).toEqual([]);
      expect(f.errors).toEqual(['Installateur retiré : son contenu a été refusé (module non déclaré, ou fichier illisible).']);
    }
  });

  it('installateur d’une construction précédente retiré avant Wine et electron-builder : electron-builder ne le trouve pas (PKG-1)', () => {
    const s = scene([...STALE_WIN, ...SETUP, 'release/Project-OS-Setup-9.9.8.exe']);
    const f = fx(s);
    expect(distWin(f.args)).toBe(0);
    expect(s.calls.slice(0, 6)).toEqual(['node scripts/build.mjs', `rm release/win-unpacked ${RM_DIR}`, ...RM_SETUP, 'sonde wine --version']);
    expect(s.atBuilder).toEqual([['release/Project-OS-Setup-9.9.8.exe']]);
    expect(setupOn(s.disk)).toEqual(['release/Project-OS-Setup-9.9.8.exe', ...SETUP].sort());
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
      expect(s.calls.slice(-1 - RM_SETUP.length)).toEqual(['xvfb-run -a npx electron-builder --win nsis --publish never', ...RM_SETUP]);
      expect(s.inspected).toEqual([]);
      expect(setupOn(s.disk)).toEqual([]);
      expect(f.errors).toEqual([echec(cause)]);
      expect(f.errors[0]).not.toBe(REFUS);
    }
  });

  it('certificat donné (D-1125) : electron-builder signe sous Windows ; empreinte fausse ou autre système, rien n’est construit', () => {
    const cert = 'AB'.repeat(20);
    const win = scene(STALE_WIN);
    const fw = fx(win, { platform: 'win32', env: { PROJECT_OS_SIGN_CERT: cert } });
    expect(distWin(fw.args)).toBe(0);
    expect(win.calls).toContain(`npx electron-builder --win nsis --publish never -c.win.signExecutable=true -c.win.signtoolOptions.certificateSha1=${cert} -c.forceCodeSigning=true`);
    for (const over of [{ platform: 'win32' as const, env: { PROJECT_OS_SIGN_CERT: 'AB12' } }, { env: { PROJECT_OS_SIGN_CERT: cert } }]) {
      const s = scene(STALE_WIN);
      const f = fx(s, over);
      expect(distWin(f.args)).toBe(1);
      expect(s.calls).toEqual([]);
      expect(f.errors).toHaveLength(1);
    }
  });

  it('Windows, ou Linux avec écran : electron-builder direct ; Wine absent : arrêt avant electron-builder', () => {
    const win = scene(STALE_WIN);
    const fw = fx(win, { platform: 'win32' });
    expect(distWin(fw.args)).toBe(0);
    expect(win.calls).toEqual(['node scripts/build.mjs', `rm release/win-unpacked ${RM_DIR}`, ...RM_SETUP, 'npx electron-builder --win nsis --publish never', 'node scripts/check-package.mjs release/win-unpacked', CHECK_SETUP, COPY]);
    expect(fw.envs).toEqual([{ FOO: 'bar' }]);

    const display = scene(STALE_WIN);
    const fd = fx(display, { env: { DISPLAY: ':0' } });
    expect(distWin(fd.args)).toBe(0);
    expect(display.calls[6]).toBe('npx electron-builder --win nsis --publish never');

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
    const rmProduced = [produced, `${produced}.blockmap`, produced.replace(/\.exe$/, '.cdx.json')].map((f) => `rm ${f} {"force":true}`);
    const readFile = (path: string) => readFileSync(join(root, path), 'utf8');
    const s = scene(STALE_WIN, { check: { status: 1 } });
    const f = fx(s, { readFile });
    expect(distWin(f.args)).toBe(1);
    expect(s.calls.slice(2, 5)).toEqual(rmProduced);
    expect(s.calls.slice(-3)).toEqual(rmProduced);
    const failed = scene(STALE_WIN, { builder: { status: 1 }, writes: true });
    const ff = fx(failed, { readFile });
    expect(distWin(ff.args)).toBe(1);
    expect(failed.calls.slice(2, 5)).toEqual(rmProduced);
    expect(failed.calls.slice(-3)).toEqual(rmProduced);
    expect(ff.errors[0]).toContain(`; ${produced} et son .blockmap`);
  });

  /**
   * Issue #8, portage à la main du brouillon Codex de la PR #14 (`01816427`, jamais fusionné) : `distWin` échoue fermé
   * quand un effet lève une exception (construction, sonde de Wine, electron-builder, inspection), quand un résultat
   * n'est pas un succès franc (indéfini, `error`, `signal`), quand un retrait résiste (installateur verrouillé par
   * l'antivirus) ou quand la version lue ne peut pas servir de nom de fichier. Un installateur encore présent n'est
   * jamais annoncé comme retiré ; le texte de l'exception reste dans le message ; le code d'échec est rendu tel quel.
   */
  describe('issue #8 (PR #14 portée à la main) : exception, résultat douteux, retrait refusé ou version invalide : échec fermé', () => {
    type Run = Parameters<typeof distWin>[0]['run'];
    /** Jamais touchés : installateur d'une version précédente, donnée de l'utilisateur. */
    const PRIOR = 'release/Project-OS-Setup-9.9.8.exe';
    const KEEP = [PRIOR, 'donnees/reunion.wav'];
    const INITIAL = [...STALE_WIN, ...SETUP, ...KEEP];
    const start = (opts: Parameters<typeof scene>[1] = {}) => scene(INITIAL, opts);
    const kept = (s: ReturnType<typeof scene>) => KEEP.every((p) => s.disk.has(p));
    const locked = (path: string) => `EBUSY: resource busy or locked, unlink '${path}'`;
    /** Retrait refusé (verrou de l'antivirus imité) sur les chemins choisis ; l'appel est noté, suivi de « : EBUSY ». */
    const locking = (s: ReturnType<typeof scene>, refuse: (path: string) => boolean) =>
      ((path: string, o?: RmOptions) => {
        if (!refuse(path)) return s.rm(path, o);
        s.calls.push(`rm ${path} ${JSON.stringify(o)} : EBUSY`);
        throw Object.assign(new Error(locked(path)), { code: 'EBUSY' });
      }) as unknown as typeof rmSync;
    /** L'étape `step` joue son effet factice (paquet écrit, inspection notée), puis rend `answer()` ou lève. */
    const at = (s: ReturnType<typeof scene>, step: string, answer: () => unknown) =>
      ((cmd: string, args: string[]) => {
        const r = s.run(cmd, args);
        return [cmd, ...args].includes(step) ? answer() : r;
      }) as Run;
    const raise = (text: string) => () => {
      throw new Error(text);
    };
    const BUILDER = 'electron-builder';
    const CHECK = 'scripts/check-package.mjs';

    it('exception d’electron-builder ou de l’inspection : sortie 1, installateur et .blockmap retirés, texte de l’exception gardé', () => {
      for (const [step, text] of [
        [BUILDER, 'échec synchrone du lanceur'],
        [CHECK, 'échec synchrone de l’inspection'],
      ] as const) {
        const s = start();
        const f = fx(s, { run: at(s, step, raise(text)) });
        expect(distWin(f.args), step).toBe(1);
        expect(s.calls.slice(-RM_SETUP.length), step).toEqual(RM_SETUP);
        expect(setupOn(s.disk), step).toEqual([PRIOR]);
        expect(kept(s), step).toBe(true);
        expect(f.errors, step).toHaveLength(1);
        expect(f.errors[0], step).toMatch(/^Installateur retiré : le lancement d(’electron-builder|e l’inspection) a levé une exception \(/);
        expect(f.errors[0], step).toContain(text);
      }
    });

    it('vraie exception d’argument de spawnSync (timeout: NaN) pendant electron-builder : échec fermé, inspection non lancée', () => {
      const s = start();
      const f = fx(s, { run: at(s, BUILDER, () => spawnSync(process.execPath, [], { timeout: NaN })) });
      expect(distWin(f.args)).toBe(1);
      expect(s.calls.some((c) => c.includes(CHECK))).toBe(false);
      expect(setupOn(s.disk)).toEqual([PRIOR]);
      expect(f.errors).toHaveLength(1);
      expect(f.errors[0]).toContain('The value of "timeout" is out of range');
    });

    it('installateur verrouillé après l’échec : .blockmap tenté quand même, rien d’annoncé comme retiré, code d’échec gardé', () => {
      for (const [opts, code, reason] of [
        [{ check: { status: 8 } }, 8, 'le paquet a été refusé par l’inspection'],
        [{ builder: { status: 3 }, writes: true }, 3, 'electron-builder a échoué (code 3)'],
      ] as const) {
        const s = start(opts);
        const f = fx(s, { rm: locking(s, (p) => p === SETUP[0] && s.atBuilder.length > 0) });
        expect(distWin(f.args), reason).toBe(code);
        expect(s.calls.slice(-3), reason).toEqual([`${RM_SETUP[0]} : EBUSY`, ...RM_SETUP.slice(1)]);
        expect(setupOn(s.disk), reason).toEqual([PRIOR, SETUP[0]]);
        expect(f.errors, reason).toEqual([
          `Retrait impossible de ${SETUP[0]} : ${locked(SETUP[0])}`,
          `Nettoyage incomplet : ${reason} ; ${SETUP[0]} ou son .blockmap n’a pas pu être retiré : installateur non accepté, ne pas diffuser les fichiers résiduels.`,
        ]);
        expect(f.errors.some((m) => m.startsWith('Installateur retiré')), reason).toBe(false);
        expect(kept(s), reason).toBe(true);
      }
    });

    it('nettoyage initial incomplet (installateur précédent verrouillé) : .blockmap tenté, electron-builder non lancé, sortie 1', () => {
      const s = start();
      const f = fx(s, { rm: locking(s, (p) => p === SETUP[0]) });
      expect(distWin(f.args)).toBe(1);
      expect(s.calls).toEqual(['node scripts/build.mjs', `rm release/win-unpacked ${RM_DIR}`, `${RM_SETUP[0]} : EBUSY`, ...RM_SETUP.slice(1)]);
      expect(setupOn(s.disk)).toEqual([PRIOR, SETUP[0]]);
      expect(f.errors).toEqual([
        `Retrait impossible de ${SETUP[0]} : ${locked(SETUP[0])}`,
        'Nettoyage incomplet des sorties précédentes : construction NSIS refusée ; ne pas diffuser les fichiers résiduels de release/.',
      ]);
      expect(kept(s)).toBe(true);
    });

    it('dossier dépaqueté verrouillé : installateur et .blockmap précédents retirés quand même, electron-builder non lancé', () => {
      const s = start();
      const f = fx(s, { rm: locking(s, (p) => p === UNPACKED) });
      expect(distWin(f.args)).toBe(1);
      expect(s.calls).toEqual(['node scripts/build.mjs', `rm release/win-unpacked ${RM_DIR} : EBUSY`, ...RM_SETUP]);
      expect(setupOn(s.disk)).toEqual([PRIOR]);
      expect(STALE_WIN.every((p) => s.disk.has(p))).toBe(true);
      expect(f.errors[0]).toBe(`Retrait impossible de ${UNPACKED} : ${locked(UNPACKED)}`);
      expect(f.errors[1]).toMatch(/^Nettoyage incomplet des sorties précédentes/);
      expect(kept(s)).toBe(true);
    });

    for (const metadata of ['{}', '{"version":42}', '{"version":null}', '{bad json', '{"version":"../../donnees/reunion.wav"}', '{"version":"9.9.9\\nx"}', '{"version":"9.9.9/autre"}', '{"version":"9.9.9 "}', 'null']) {
      it(`métadonnées invalides ${metadata} : refus avant toute construction, aucun appel ni retrait`, () => {
        const s = start();
        const f = fx(s, { readFile: () => metadata });
        expect(distWin(f.args)).toBe(1);
        expect(s.calls).toEqual([]);
        expect([...s.disk].sort()).toEqual([...INITIAL].sort());
        expect(f.errors).toHaveLength(1);
        expect(f.errors[0]).toMatch(/^(Version de paquet invalide \(.*\)|package\.json illisible \(.+\)) : aucun fichier supprimé, construction NSIS refusée\.$/s);
      });
    }

    it('package.json absent (lecture qui lève) : refus avant toute construction, texte de l’exception gardé', () => {
      const s = start();
      const f = fx(s, { readFile: raise("ENOENT: no such file or directory, open 'package.json'") });
      expect(distWin(f.args)).toBe(1);
      expect(s.calls).toEqual([]);
      expect(f.errors).toEqual(["package.json illisible (ENOENT: no such file or directory, open 'package.json') : aucun fichier supprimé, construction NSIS refusée."]);
    });

    for (const step of [BUILDER, CHECK]) {
      for (const [label, value, cause] of [
        ['résultat indéfini', undefined, 'processus interrompu ou non lancé'],
        ['statut 0 avec erreur', { status: 0, error: new Error('spawnSync npx ETIMEDOUT') }, 'processus interrompu ou non lancé : spawnSync npx ETIMEDOUT'],
        ['statut 0 avec signal', { status: 0, signal: 'SIGTERM' }, 'processus interrompu ou non lancé : signal SIGTERM'],
      ] as const) {
        it(`${step} : ${label} jamais accepté, sortie 1, installateur et .blockmap retirés`, () => {
          const s = start();
          const f = fx(s, { run: at(s, step, () => value) });
          expect(distWin(f.args)).toBe(1);
          expect(s.calls.slice(-RM_SETUP.length)).toEqual(RM_SETUP);
          expect(setupOn(s.disk)).toEqual([PRIOR]);
          expect(kept(s)).toBe(true);
          if (step === CHECK) expect(f.errors).toEqual([REFUS]);
          else {
            expect(s.calls.some((c) => c.includes(CHECK))).toBe(false);
            expect(f.errors).toEqual([echec(cause)]);
          }
        });
      }
    }

    it('exception de la construction : sortie 1, rien retiré ni empaqueté, texte de l’exception gardé', () => {
      const s = start();
      const f = fx(s, { run: at(s, 'scripts/build.mjs', raise('échec synchrone de la construction')) });
      expect(distWin(f.args)).toBe(1);
      expect(s.calls).toEqual(['node scripts/build.mjs']);
      expect([...s.disk].sort()).toEqual([...INITIAL].sort());
      expect(f.errors).toEqual(['Construction de l’application interrompue par une exception (échec synchrone de la construction) : aucun installateur construit.']);
    });

    it('exception de la sonde de Wine : sortie 1, electron-builder non lancé', () => {
      const s = start();
      const f = fx(s, { probe: raise('échec synchrone de la sonde') });
      expect(distWin(f.args)).toBe(1);
      expect(s.calls).toEqual(['node scripts/build.mjs', `rm release/win-unpacked ${RM_DIR}`, ...RM_SETUP]);
      expect(setupOn(s.disk)).toEqual([PRIOR]);
      expect(f.errors).toEqual(['Vérification de Wine interrompue par une exception (échec synchrone de la sonde) : electron-builder non lancé.']);
    });

    // Relecture du portage : passed() est aussi exigé de la construction et de la sonde de Wine (un simple test du
    // statut laissait passer un statut 0 accompagné d'une erreur de lancement ou d'un signal).
    for (const [label, value] of [
      ['statut 0 avec erreur', { status: 0, error: new Error('spawnSync node ETIMEDOUT') }],
      ['statut 0 avec signal', { status: 0, signal: 'SIGKILL' }],
    ] as const) {
      it(`construction : ${label} jamais acceptée, sortie 1, rien retiré ni empaqueté`, () => {
        const s = start();
        const f = fx(s, { run: at(s, 'scripts/build.mjs', () => value) });
        expect(distWin(f.args)).toBe(1);
        expect(s.calls).toEqual(['node scripts/build.mjs']);
        expect([...s.disk].sort()).toEqual([...INITIAL].sort());
      });

      it(`sonde de Wine : ${label} jamais acceptée, sortie 1, electron-builder non lancé`, () => {
        const s = start();
        const f = fx(s, { probe: () => value });
        expect(distWin(f.args)).toBe(1);
        expect(s.calls).toEqual(['node scripts/build.mjs', `rm release/win-unpacked ${RM_DIR}`, ...RM_SETUP]);
        expect(s.atBuilder).toEqual([]);
        expect(f.errors).toEqual(['Wine est introuvable : exécutez « sudo bash scripts/cloud/install-wine.sh » (Linux) ou construisez sous Windows.']);
      });
    }

    it('borne de longueur de la version : 160 caractères admis, 161 refusés avant toute construction', () => {
      const at160 = `1.0.0-${'a'.repeat(154)}`;
      const at161 = `${at160}a`;
      expect([at160.length, at161.length]).toEqual([160, 161]);
      const admitted = start();
      const a = fx(admitted, { readFile: () => JSON.stringify({ version: at160 }) });
      distWin(a.args);
      expect(admitted.calls[0]).toBe('node scripts/build.mjs');
      expect(a.errors.some((m) => m.startsWith('Version de paquet invalide'))).toBe(false);
      const refused = start();
      const r = fx(refused, { readFile: () => JSON.stringify({ version: at161 }) });
      expect(distWin(r.args)).toBe(1);
      expect(refused.calls).toEqual([]);
      expect([...refused.disk].sort()).toEqual([...INITIAL].sort());
      expect(r.errors).toHaveLength(1);
      expect(r.errors[0]).toMatch(/^Version de paquet invalide \(/);
    });

    it('plantage sous Windows (code NTSTATUS > 255) : code rendu tel quel, jamais ramené à 1 ni à 0', () => {
      for (const [opts, code] of [
        [{ builder: { status: 0xc0000005 }, writes: true }, 0xc0000005],
        [{ check: { status: 0xc0000409 } }, 0xc0000409],
      ] as const) {
        const s = start(opts);
        const f = fx(s);
        expect(distWin(f.args)).toBe(code);
        expect(setupOn(s.disk)).toEqual([PRIOR]);
      }
    });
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

  it('dist-win.mjs (issue #8) : vrai rmSync qui lève (un dossier à la place de l’installateur) : .blockmap retiré, electron-builder non lancé, sortie 1', () => {
    const { work, exec } = setup([...STALE_WIN, SETUP[1], `${SETUP[0]}/contenu`], { version: '9.9.9' });
    const r = exec('dist-win.mjs', []);
    expect(r.status).toBe(1);
    expect(r.calls.map((c) => [c['tool'], ...(c['args'] as string[])].join(' '))).toEqual(['node scripts/build.mjs']);
    expect(existsSync(join(work, SETUP[0], 'contenu'))).toBe(true);
    expect(existsSync(join(work, SETUP[1]))).toBe(false);
    expect(existsSync(join(work, UNPACKED))).toBe(false);
    expect(r.stderr).toContain(`Retrait impossible de ${SETUP[0]} : Path is a directory`);
    expect(r.stderr).toContain('Nettoyage incomplet des sorties précédentes : construction NSIS refusée');
  });

  it('dist-win.mjs (issue #8) : version de package.json qui sortirait de release/ : refus, rien lancé ni retiré', () => {
    const { work, exec } = setup([...STALE_WIN, ...SETUP], { version: '../../9.9.9' });
    const r = exec('dist-win.mjs', []);
    expect(r.status).toBe(1);
    expect(r.calls).toEqual([]);
    for (const p of [...STALE_WIN, ...SETUP]) expect(existsSync(join(work, p)), p).toBe(true);
    expect(r.stderr.trim()).toBe('Version de paquet invalide ("../../9.9.9") : aucun fichier supprimé, construction NSIS refusée.');
  });
});
