/**
 * Essais des fixtures ODB des essais réels (choix des polices, lanceur de l'installation fictive), sans produit, base,
 * Electron ni Bubblewrap. Portage vitest de `tests/odb-fonts/profile.node.mjs` (commit `5c2947f97`, branche
 * `reprise/2026-10-14-odb-nonregression`) : le chargeur `node:vm` d'origine est remplacé par `vi.mock`. Les chemins de
 * l'hôte (`/usr/share/fonts`, `/etc/fonts`) sont redirigés vers une arborescence fictive : ces essais tournent aussi
 * sous Windows. Ils ne prouvent rien sur Debian 13 : la preuve réelle (tranche T-D d'ODB-FINALISATION) reste à faire.
 */
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const SYSTEM_FONTS = '/usr/share/fonts';
const etat = vi.hoisted(() => ({
  hostRoot: '' as string,
  missingSystemFonts: false,
  calls: [] as { operation: string; path: string }[],
}));
const HOST_TARGETS = ['/usr/share/fonts', '/etc/fonts', '/usr/lib/libreoffice', '/etc/firebird/4.0', '/etc/passwd'];

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  // Seuls les chemins de l'hôte que nomment les emplacements fictifs sont redirigés vers l'arborescence fictive.
  const hote = (value: unknown): string => {
    const path = String(value);
    if (!etat.hostRoot) return path;
    const cible = HOST_TARGETS.find((target) => path === target || path.startsWith(target + '/'));
    return cible ? join(etat.hostRoot, path) : path;
  };
  const wrapped: Record<string, unknown> = {};
  for (const name of ['existsSync', 'realpathSync', 'readFileSync', 'writeFileSync', 'unlinkSync'] as const) {
    const original = actual[name] as (...args: unknown[]) => unknown;
    wrapped[name] = (...args: unknown[]) => {
      etat.calls.push({ operation: name, path: String(args[0]) });
      if (etat.missingSystemFonts && name === 'realpathSync' && args[0] === SYSTEM_FONTS) {
        throw Object.assign(new Error('synthetic unavailable font directory'), { code: 'ENOENT' });
      }
      return original(hote(args[0]), ...args.slice(1));
    };
  }
  return { ...actual, ...wrapped, default: { ...actual, ...wrapped } };
});
vi.mock('../../src/backend/util/odb-isolation', () => ({
  ODB_RUNTIME_SLOTS: Object.freeze([
    { slot: 'fonts', target: '/usr/share/fonts', kind: 'directory' },
    { slot: 'office', target: '/usr/lib/libreoffice', kind: 'directory' },
    { slot: 'fontConfiguration', target: '/etc/fonts', kind: 'directory' },
    { slot: 'firebirdConfiguration', target: '/etc/firebird/4.0', kind: 'directory' },
    { slot: 'passwd', target: '/etc/passwd', kind: 'file' },
  ].map((slot) => Object.freeze(slot))),
}));
vi.mock('../../src/backend/modules/imports/odb', async () => {
  const { mkdirSync, rmSync, writeFileSync } = await vi.importActual<typeof import('node:fs')>('node:fs');
  const path = await vi.importActual<typeof import('node:path')>('node:path');
  return {
    writeOdbPrivateConfiguration: (directory: string) => {
      etat.calls.push({ operation: 'privateConfiguration', path: directory });
      mkdirSync(directory, { recursive: true });
      const engine = path.join(directory, 'firebird'); mkdirSync(engine, { recursive: true });
      // Un second passage sur le même dossier trouve les copies en mode 0o400 posées par `runtimeForTest` : elles sont
      // retirées avant réécriture (sinon EACCES hors compte root, relevé par la CI Linux du 2026-12-14).
      for (const name of ['plugins.conf', 'fbintl.conf']) {
        rmSync(path.join(engine, name), { force: true });
        writeFileSync(path.join(engine, name), 'placeholder\n');
      }
      const passwd = path.join(directory, 'passwd'); writeFileSync(passwd, 'fixture:x:1000:1000::/work:\n');
      return { firebirdConfiguration: engine, passwd };
    },
    createOdbReader: (options: unknown) => options,
  };
});
vi.mock('../../src/backend/util/external-process', () => ({
  runExternal: () => { throw new Error('OS execution is outside these tests'); },
}));

type RuntimeModule = typeof import('../fixtures/imports/odb/runtime');
type InstallationModule = typeof import('../fixtures/imports/odb/e2e-installation');
type Mount = { slot: string; kind: string; sourceRealPath: string };

let tree: { root: string; host: string; prepared: string; fonts: string; firebird: string; hostFonts: string };
let configurations = 0;
const config = () => join(tree.root, `configuration-${++configurations}`);
const fontSource = (runtime: { mounts: readonly Mount[] }) => runtime.mounts.find((mount) => mount.slot === 'fonts')!.sourceRealPath;

beforeEach(() => {
  const root = fs.mkdtempSync(join(tmpdir(), 'pos-odb-fixtures-'));
  const prepared = join(root, 'prepared'); const host = join(root, 'host');
  const fonts = join(prepared, 'usr/share/fonts'); const firebird = join(prepared, 'etc/firebird/4.0');
  const hostFonts = join(host, 'usr/share/fonts');
  for (const directory of [fonts, join(prepared, 'usr/lib/libreoffice'), firebird, hostFonts, join(host, 'etc/fonts')]) fs.mkdirSync(directory, { recursive: true });
  // Aucune vraie police : ces essais ne prétendent ni lire ni afficher une police.
  fs.writeFileSync(join(fonts, 'synthetic-data-marker'), 'fixture data only\n');
  fs.writeFileSync(join(hostFonts, 'synthetic-host-marker'), 'fixture host only\n');
  for (const name of ['plugins.conf', 'fbintl.conf']) fs.writeFileSync(join(firebird, name), `closed-test-${name}\n`);
  tree = { root, host, prepared, fonts, firebird, hostFonts };
  etat.hostRoot = host; etat.missingSystemFonts = false; etat.calls = [];
});
afterEach(() => {
  vi.unstubAllEnvs();
  etat.hostRoot = '';
  fs.rmSync(tree.root, { recursive: true, force: true });
});

async function load(prepared: string = tree.prepared): Promise<{ runtime: RuntimeModule; installation: InstallationModule }> {
  vi.resetModules();
  vi.stubEnv('PROJECT_OS_ODB_TEST_RUNTIME', prepared);
  const runtime = await import('../fixtures/imports/odb/runtime');
  const installation = await import('../fixtures/imports/odb/e2e-installation');
  return { runtime, installation };
}

describe('runtimeForTest : polices des essais de données et des essais de bureau', () => {
  it('le profil « data » par défaut garde les polices préparées, pas celles de l’hôte', async () => {
    const { runtime } = await load();
    expect(fontSource(await runtime.runtimeForTest(config()))).toBe(fs.realpathSync(tree.fonts));
  });
  it('le profil « data » explicite égale le défaut', async () => {
    const { runtime } = await load();
    expect(fontSource(await runtime.runtimeForTest(config(), 'data'))).toBe(fontSource(await runtime.runtimeForTest(config())));
  });
  it('le profil bureau choisit /usr/share/fonts même quand des polices préparées existent', async () => {
    const { runtime } = await load();
    etat.calls = [];
    expect(fontSource(await runtime.runtimeForTest(config(), 'desktop'))).toBe(fs.realpathSync(tree.hostFonts));
    expect(etat.calls).toContainEqual({ operation: 'realpathSync', path: SYSTEM_FONTS });
  });
  it('bureau puis données : aucun état retenu', async () => {
    const { runtime } = await load();
    await runtime.runtimeForTest(config(), 'desktop');
    expect(fontSource(await runtime.runtimeForTest(config()))).toBe(fs.realpathSync(tree.fonts));
  });
  it('des appels entrelacés gardent chacun leur profil', async () => {
    const { runtime } = await load();
    const profiles = ['data', 'desktop', 'data', 'desktop', 'data'] as const;
    const results = await Promise.all(profiles.map((profile) => runtime.runtimeForTest(config(), profile)));
    results.forEach((result, index) => expect(fontSource(result))
      .toBe(fs.realpathSync(profiles[index] === 'desktop' ? tree.hostFonts : tree.fonts)));
  });
  it('readerForTest garde le profil « data » pour les essais du moteur', async () => {
    const { runtime } = await load();
    const options = runtime.readerForTest() as unknown as { platform: string; runtime: (c: string) => Promise<{ mounts: Mount[] }> };
    expect(options.platform).toBe('linux');
    expect(fontSource(await options.runtime(config()))).toBe(fs.realpathSync(tree.fonts));
  });
  it('un profil undefined garde le défaut « data »', async () => {
    const { runtime } = await load();
    expect(fontSource(await runtime.runtimeForTest(config(), undefined))).toBe(fs.realpathSync(tree.fonts));
  });
  for (const [name, profile] of [['vide', ''], ['casse', 'Desktop'], ['inconnu', 'fast'], ['null', null],
    ['booléen', true], ['objet', {}], ['tableau', ['desktop']], ['nombre', 1]] as const) {
    it(`un profil invalide (${name}) échoue avant la création de la configuration privée`, async () => {
      const { runtime } = await load();
      const configuration = config();
      await expect(runtime.runtimeForTest(configuration, profile as never)).rejects.toThrow(/font profile/);
      expect(fs.existsSync(configuration)).toBe(false);
      expect(etat.calls.some((call) => call.operation === 'privateConfiguration')).toBe(false);
    });
  }
  it('un environnement préparé absent reste une erreur en profil « data »', async () => {
    const { runtime } = await load(join(tree.root, 'does-not-exist-projectos-odb-fixture'));
    await expect(runtime.runtimeForTest(config())).rejects.toThrow(/runtime is missing/);
  });
  it('le profil bureau ne contourne pas l’exigence de l’environnement préparé', async () => {
    const { runtime } = await load('');
    await expect(runtime.runtimeForTest(config(), 'desktop')).rejects.toThrow(/runtime is missing/);
  });
  it('sans polices préparées, le profil « data » retombe sur l’hôte comme avant', async () => {
    const { runtime } = await load();
    fs.rmSync(tree.fonts, { recursive: true });
    expect(fontSource(await runtime.runtimeForTest(config()))).toBe(fs.realpathSync(tree.hostFonts));
  });
  it('des polices de l’hôte absentes ne cassent pas le profil « data » préparé', async () => {
    const { runtime } = await load();
    etat.missingSystemFonts = true;
    expect(fontSource(await runtime.runtimeForTest(config()))).toBe(fs.realpathSync(tree.fonts));
  });
  it('des polices de l’hôte absentes ne sont pas remplacées en silence en profil bureau', async () => {
    const { runtime } = await load();
    etat.missingSystemFonts = true;
    await expect(runtime.runtimeForTest(config(), 'desktop')).rejects.toMatchObject({ code: 'ENOENT' });
  });
  it('une source préparée en lien symbolique est encore résolue avant d’être rendue', async () => {
    const { runtime } = await load();
    const moved = join(tree.root, 'prepared-fonts-real');
    fs.renameSync(tree.fonts, moved);
    fs.symlinkSync(moved, tree.fonts, 'junction');
    expect(fontSource(await runtime.runtimeForTest(config()))).toBe(fs.realpathSync(moved));
  });
  it('le choix des polices ne lit ni n’écrit aucun octet de police', async () => {
    const { runtime } = await load();
    await runtime.runtimeForTest(config(), 'data');
    await runtime.runtimeForTest(config(), 'desktop');
    const contenu = etat.calls.filter((call) => ['readFileSync', 'writeFileSync', 'unlinkSync'].includes(call.operation));
    expect(contenu.some((call) => call.path.startsWith(tree.fonts) || call.path.startsWith(SYSTEM_FONTS))).toBe(false);
  });
  // Le lecteur ODB n'existe que sous Linux x64 (Debian 13, Bubblewrap) ; cet essai réécrit deux fois la même configuration
  // privée, dont les fichiers sont rangés en lecture seule : refusé par Windows (EPERM), sans objet sur cette plate-forme.
  it.skipIf(process.platform === 'win32')('tous les montages autres que les polices sont identiques dans les deux profils', async () => {
    const { runtime } = await load();
    const configuration = config();
    const data = await runtime.runtimeForTest(configuration, 'data');
    const desktop = await runtime.runtimeForTest(configuration, 'desktop');
    expect(data.mounts.filter((m) => m.slot !== 'fonts')).toEqual(desktop.mounts.filter((m) => m.slot !== 'fonts'));
    expect(data.mounts.map(({ slot, kind }) => ({ slot, kind }))).toEqual([
      { slot: 'fonts', kind: 'directory' }, { slot: 'office', kind: 'directory' }, { slot: 'fontConfiguration', kind: 'directory' },
      { slot: 'firebirdConfiguration', kind: 'directory' }, { slot: 'passwd', kind: 'file' },
    ]);
  });
  it('l’identité de l’environnement et la configuration d’isolement ne dépendent pas du profil', async () => {
    const { runtime } = await load();
    const data = await runtime.runtimeForTest(config());
    const desktop = await runtime.runtimeForTest(config(), 'desktop');
    for (const key of ['platform', 'architecture', 'profile', 'bwrapPath', 'bwrapVersion', 'runtimeFingerprint'] as const) {
      expect(data[key]).toBe(desktop[key]);
    }
    expect(desktop.bwrapPath).toBe('/usr/bin/bwrap');
    expect(desktop.runtimeFingerprint).toBe('0'.repeat(64)); // fictive, pas une empreinte qualifiée du produit
  });
  it('les réglages privés de Firebird gardent leurs octets et un mode restrictif', async () => {
    const { runtime } = await load();
    const configuration = config();
    await runtime.runtimeForTest(configuration, 'desktop');
    for (const name of ['plugins.conf', 'fbintl.conf']) {
      const file = join(configuration, 'firebird', name);
      expect(fs.readFileSync(file)).toEqual(fs.readFileSync(join(tree.firebird, name)));
      if (process.platform !== 'win32') expect(fs.statSync(file).mode & 0o777).toBe(0o400);
    }
  });
  it('des demandes répétées en profil « data » ne résolvent jamais les polices de l’hôte', async () => {
    const { runtime } = await load();
    etat.calls = [];
    for (let index = 0; index < 12; index++) await runtime.runtimeForTest(config());
    expect(etat.calls.filter((call) => call.operation === 'realpathSync' && call.path === SYSTEM_FONTS)).toHaveLength(0);
  });
});

describe('prepareE2eInstallation : profil bureau', () => {
  for (const unavailable of [false, true]) {
    it(`l’installation Electron demande le profil bureau (Bubblewrap intérieur absent=${unavailable})`, async () => {
      const sentinel = new Error('stop before installation or OS access');
      const runtimeForTest = vi.fn(async () => { throw sentinel; });
      vi.resetModules();
      vi.doMock('../fixtures/imports/odb/runtime', () => ({ runtimeForTest }));
      try {
        const installation = await import('../fixtures/imports/odb/e2e-installation');
        await expect(installation.prepareE2eInstallation('/synthetic-installation', unavailable)).rejects.toBe(sentinel);
      } finally { vi.doUnmock('../fixtures/imports/odb/runtime'); }
      expect(runtimeForTest.mock.calls).toEqual([[join('/synthetic-installation', 'configuration'), 'desktop']]);
    });
  }
});

describe('installationLauncherArguments : arguments du lanceur, racine injectée', () => {
  function hostTree(withWorkspace: boolean) {
    const root = join(tree.root, 'fake-root');
    for (const directory of ['usr/bin', 'etc', 'home/user/project-os-desktop', 'proc', 'dev', 'tmp', 'opt']) fs.mkdirSync(join(root, directory), { recursive: true });
    if (withWorkspace) fs.mkdirSync(join(root, 'workspace'));
    if (process.platform !== 'win32') fs.symlinkSync('usr/bin', join(root, 'bin'));
    return root;
  }
  const pairs = (args: readonly string[], option: string) => args.flatMap((arg, i) => arg === option ? [[args[i + 1], args[i + 2]]] : []);

  it('ne monte pas un /workspace absent et monte le dépôt courant en écriture', async () => {
    const { installation } = await load();
    const hostRoot = hostTree(false); fs.mkdirSync(join(hostRoot, 'tmp', 'passage'));
    const args = installation.installationLauncherArguments({ hostRoot, repository: '/home/user/project-os-desktop',
      mirror: join(tree.root, 'mirror'), mirrored: new Set(['/usr']) });
    expect(args.some((arg) => arg === '/workspace' || arg.endsWith('workspace'))).toBe(false);
    expect(pairs(args, '--bind')).toContainEqual([join(hostRoot, '/home/user/project-os-desktop'), '/home/user/project-os-desktop']);
    // /tmp neuf, au compte de l'essai, avec ce que contient celui de l'hôte : l'application refuse d'écrire sous un dossier d'un tiers.
    expect(pairs(args, '--tmpfs').map(([target]) => target)).toEqual(['/', '/tmp']);
    expect(pairs(args, '--bind-try')).toEqual([[join(hostRoot, 'tmp', 'passage'), '/tmp/passage']]);
    expect(args.indexOf('/tmp/passage')).toBeGreaterThan(args.indexOf('/tmp'));
    expect(pairs(args, '--ro-bind')).toContainEqual([join(tree.root, 'mirror', '/usr'), '/usr']);
    expect(pairs(args, '--ro-bind')).toContainEqual([join(hostRoot, '/etc'), '/etc']);
    expect(pairs(args, '--ro-bind')).toContainEqual([hostRoot, '/test-host']);
    for (const skipped of ['/proc', '/dev', '/tmp']) expect(pairs(args, '--ro-bind').some(([, target]) => target === skipped)).toBe(false);
    if (process.platform !== 'win32') expect(pairs(args, '--symlink')).toContainEqual(['usr/bin', '/bin']);
    // Le dépôt est monté en écriture après les montages en lecture seule, pour qu'il les recouvre.
    expect(args.lastIndexOf('/home/user/project-os-desktop')).toBeGreaterThan(args.lastIndexOf('--ro-bind'));
  });
  it('un /workspace présent n’est monté qu’en lecture seule, comme tout autre dossier', async () => {
    const { installation } = await load();
    const hostRoot = hostTree(true);
    const args = installation.installationLauncherArguments({ hostRoot, repository: '/home/user/project-os-desktop',
      mirror: join(tree.root, 'mirror'), mirrored: new Set() });
    expect(pairs(args, '--ro-bind')).toContainEqual([join(hostRoot, '/workspace'), '/workspace']);
    expect(pairs(args, '--bind').some(([, target]) => target === '/workspace')).toBe(false);
  });
  it('ne monte ni /tmp ni /dev absents', async () => {
    const { installation } = await load();
    const hostRoot = hostTree(false);
    fs.rmSync(join(hostRoot, 'tmp'), { recursive: true }); fs.rmSync(join(hostRoot, 'dev'), { recursive: true });
    const args = installation.installationLauncherArguments({ hostRoot, repository: '/home/user/project-os-desktop',
      mirror: join(tree.root, 'mirror'), mirrored: new Set() });
    expect(args).not.toContain('/tmp');
    expect(args).not.toContain('/dev');
    expect(args).toContain('--proc');
  });
  it('refuse un dépôt absent au lieu de laisser Bubblewrap échouer', async () => {
    const { installation } = await load();
    const hostRoot = hostTree(false);
    expect(() => installation.installationLauncherArguments({ hostRoot, repository: '/workspace/absent',
      mirror: join(tree.root, 'mirror'), mirrored: new Set() })).toThrow(/repository/);
  });
});
