/**
 * D229-DOSSIER-RESERVE (UC-42) — décision du propriétaire du 2026-11-15 sur le point 7 de la section D-226 de
 * `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` (« corrige comme tu recommandes », option (a)). Constat SEC-1 de la revue de
 * D-227 : le dossier réservé (`projets-partages`) n'était contrôlé (« pas un lien ») qu'une fois, au début de la liste ;
 * remplacé ensuite par un lien de dossier (une jonction sous Windows, qui se crée sans droit particulier), la liste montrait
 * le nom et l'en-tête d'un fichier `.posprojet` d'un autre dossier. Option (a) : l'identité du dossier réservé est relevée
 * au contrôle, puis de nouveau **après** la lecture des en-têtes ; sur un écart, le dossier est dit « injoignable » et
 * aucune entrée n'est rendue. Risque restant, ratifié par le propriétaire : un échange puis une remise en place du même
 * dossier pendant la lecture (Node n'offre pas `openat`) — aucun essai ici ne prétend le fermer.
 *
 * Les relevés du dossier réservé sont injectés par `reservedIo` (jamais par une variable d'environnement) pour jouer un
 * volume qui ne donne pas de numéro de fichier (`ino` à 0 : certains partages réseau), sans date de création, ou dont le
 * chemin réel ne se relève pas. Le lien de dossier est posé en jonction (`'junction'`) : sous Linux ce type est ignoré et un
 * lien symbolique est créé ; l'essai joue donc sous Linux, par un lien symbolique, le remplacement par une jonction de
 * Windows. Les règles propres aux volumes (numéro nul, FAT, partage réseau) ne sont jouées que par injection ; aucun de ces
 * essais n'a tourné sous Windows (il est inscrit à la seconde recette Windows ciblée). Fichiers du projet écrits à la main (en-tête non signé) ; un espace réel, rien d'autre.
 */
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync, type BigIntStats } from 'node:fs';
import * as fsp from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { listProjectFiles, readHeaderOf, type ListInternals } from '../../src/backend/modules/projectfile/list';
import { inspectReserved, sameReserved, type ReservedIdentity, type ReservedIo } from '../../src/backend/modules/projectfile/shared';
import { PROJECT_FILES_DIR, PROJECT_FILE_FORMAT, PROJECT_FILE_FORMAT_VERSION } from '../../src/core/contracts/project-file';
import { listView } from '../../src/renderer/features/sharing/sharing-messages';
import { testEnv, type TestEnv } from '../helpers/backend';
import { onFakeDisk } from '../helpers/remplacer-fichier';

/** Cas de Windows : pas de drapeau « ne pas suivre de lien » à l'ouverture des en-têtes. */
const WINDOWS = { noFollow: 0 } as const;

/** Sonde : sous Windows, une jonction se crée sans droit ; ailleurs un lien symbolique. Sans ce droit (rare), les essais à lien sont sautés et le disent. */
const linkRefusal = ((): string | null => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-reserve-sonde-'));
  try {
    mkdirSync(join(dir, 'cible'));
    symlinkSync(join(dir, 'cible'), join(dir, 'lien'), 'junction');
    return null;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EPERM' || code === 'EACCES') return code;
    throw e;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
})();
const canLink = linkRefusal === null;

/**
 * Le volume des essais donne-t-il une vraie date de création ? Selon la documentation de Node (« Stat time values »), là où
 * elle manque, `birthtime` vaut `ctime` ou 0. Relevé sur le dossier temporaire du système (ancien, modifié depuis sa création).
 */
const realBirthtime = ((): boolean => {
  const st = lstatSync(dirname(tmpdir()), { bigint: true });
  return st.birthtimeNs !== 0n && st.birthtimeNs !== st.ctimeNs;
})();

function projectFile(name: string): Buffer {
  const body = Buffer.from('{"x":1}');
  const header = {
    format: PROJECT_FILE_FORMAT,
    formatVersion: PROJECT_FILE_FORMAT_VERSION,
    createdAt: '2026-10-29T10:00:00.000Z',
    createdBy: { id: '0192f0aa-0000-7000-8000-000000000001', name: 'Paul' },
    appVersion: '1.0.0',
    origin: { workspaceId: '0192f0aa-0000-7000-8000-000000000002', workspaceName: 'Espace de Paul' },
    project: { id: '0192f0aa-0000-7000-8000-000000000003', name, code: 'DEM', status: 'active', methodKey: 'simple', methodVersion: '1.0.0' },
    schema: { migrations: ['core.0001_init'] },
    history: { events: 2, head: { eventId: '0192f0aa-0000-7000-8000-000000000004', at: '2026-10-29T09:00:00.000Z' } },
    counts: { projects: 1, items: 3 },
    body: { bytes: body.length, sha256: createHash('sha256').update(body).digest('hex') },
  };
  return Buffer.concat([Buffer.from(JSON.stringify(header)), Buffer.from('\n'), body]);
}

/** Nom de projet de l'autre dossier : s'il apparaît dans le résultat, la liste a montré un fichier hors du dossier réservé. */
const ATTACK = 'Piratage-autre-dossier';

let env: TestEnv;
let app: BackendApp;
let shared = '';
let reserved = '';
let elsewhere = '';
let n = 0;

beforeAll(async () => {
  env = testEnv();
  app = env.makeApp({ defaultUserName: 'Marie' });
  await app.call('workspace.create', { directory: join(env.root, 'espaces', 'Marie'), name: 'Espace de Marie' });
  shared = join(env.root, 'partage');
  reserved = join(shared, PROJECT_FILES_DIR);
  mkdirSync(reserved, { recursive: true });
  await app.call('documents.setFolder', { folderPath: shared });
}, 60_000);
afterAll(() => env?.cleanup());
beforeEach(() => {
  // Chaque essai part d'un dossier partagé ordinaire et d'un dossier réservé vide ; un lien posé par l'essai d'avant est retiré (pas sa cible).
  const top = lstatSync(shared, { throwIfNoEntry: false });
  if (top && !top.isDirectory()) rmSync(shared);
  mkdirSync(shared, { recursive: true });
  rmSync(reserved, { recursive: true, force: true });
  mkdirSync(reserved);
  elsewhere = join(env.root, `ailleurs-${n++}`);
  mkdirSync(elsewhere);
});

const put = (dir: string, name: string, bytes: Buffer): string => {
  const path = join(dir, name);
  writeFileSync(path, bytes);
  return path;
};
/** Dossier mis de côté hors du dossier partagé (il n'est plus listé, il n'est pas retiré). */
const aside = (): string => join(env.root, `mis-de-cote-${n++}`);
const once = (act: () => void) => {
  let done = false;
  return () => {
    if (done) return;
    done = true;
    act();
  };
};
/** Crochet de la liste déclenché pour le seul fichier `name`. */
const onlyFor = (name: string, act: () => void) => (path: string) => {
  if (basename(path) === name) act();
};
/** L'attaque de SEC-1 : le dossier réservé est mis de côté et remplacé par un lien de dossier (jonction) vers un autre dossier. */
const reservedToLink = () => {
  renameSync(reserved, aside());
  symlinkSync(elsewhere, reserved, 'junction');
};
const list = (internals: ListInternals = {}) => listProjectFiles(app.requireSession(), internals);
const projectNames = (r: Awaited<ReturnType<typeof list>>) => r.entries.map((e) => e.summary?.name).sort();

/** Refus nouveau : il dit ce qui se passe et quoi faire. */
const changed = () =>
  `Le dossier partagé « ${shared} » est injoignable : le dossier « ${PROJECT_FILES_DIR} » a été remplacé, déplacé ou retiré pendant la lecture, la liste n’est donc pas montrée. Réessayez dans un moment ; si cela se reproduit, demandez à qui gère le dossier partagé de vérifier ce dossier.`;

/** Dossier dit injoignable, aucune entrée, rien de l'autre dossier ; l'écran rend cet état tel quel (bandeau d'alerte de `OpenProjectPanel`). */
function expectChanged(r: Awaited<ReturnType<typeof list>>): void {
  expect(r.folder).toEqual({ state: 'unreachable', path: reserved, message: changed() });
  expect(r.entries).toEqual([]);
  expect({ ignored: r.ignored, truncatedList: r.truncatedList, tooManyEntries: r.tooManyEntries }).toEqual({ ignored: 0, truncatedList: 0, tooManyEntries: false });
  expect(JSON.stringify(r)).not.toContain(ATTACK);
  expect(listView(r)).toEqual({ kind: 'unreachable', text: changed(), notes: [] });
}

/** Relevés du produit (`lstat` en bigint, `realpath`), chacun retouché par l'essai : joue un volume particulier. */
const io = (over: { stat?: (st: BigIntStats, call: number) => Partial<BigIntStats>; realpath?: (path: string, call: number) => Promise<string> } = {}): ReservedIo => {
  let stats = 0;
  let reals = 0;
  return {
    lstat: async (path) => {
      const st = await fsp.lstat(path, { bigint: true });
      const call = ++stats;
      return over.stat ? (Object.assign(Object.create(Object.getPrototypeOf(st) as object) as BigIntStats, st, over.stat(st, call)) as BigIntStats) : st;
    },
    realpath: (path) => (over.realpath ? over.realpath(path, ++reals) : fsp.realpath(path)),
  };
};
/** Volume qui ne donne pas de numéro de fichier (certains partages réseau). */
const NO_INO = () => io({ stat: () => ({ ino: 0n }) });

describe.skipIf(!canLink)('SEC-1 : le dossier réservé remplacé par un lien de dossier pendant la lecture', () => {
  for (const [label, internals] of [
    ['drapeau de la plate-forme', {}],
    ['Windows simulé (sans O_NOFOLLOW)', WINDOWS],
  ] as const) {
    it(`${label} : le lien est posé entre le relevé et l'ouverture d'un en-tête ; dit injoignable, rien de l'autre dossier`, async () => {
      put(reserved, 'b.posprojet', projectFile('Original'));
      put(elsewhere, 'b.posprojet', projectFile(ATTACK));
      const r = await list({ ...internals, beforeOpen: onlyFor('b.posprojet', once(reservedToLink)) });
      expectChanged(r);
    });
  }

  it('lecteur injecté : le lien est posé juste avant la lecture de l’en-tête (essai d’origine du relecteur)', async () => {
    put(reserved, 'b.posprojet', projectFile('Original'));
    put(elsewhere, 'b.posprojet', projectFile(ATTACK));
    const swap = once(reservedToLink);
    const r = await list({
      readHeader: async (p) => {
        swap();
        return readHeaderOf(p);
      },
    });
    expectChanged(r);
  });

  it('le lien est retiré après la lecture et un dossier ordinaire neuf est posé à la même place : autre numéro, dit injoignable', async () => {
    put(reserved, 'b.posprojet', projectFile('Original'));
    put(elsewhere, 'b.posprojet', projectFile(ATTACK));
    const swap = once(reservedToLink);
    const r = await list({
      readHeader: async (p) => {
        swap();
        const head = await readHeaderOf(p);
        rmSync(reserved); // le lien seul, pas sa cible
        mkdirSync(reserved);
        put(reserved, 'b.posprojet', projectFile('Original'));
        return head;
      },
    });
    expectChanged(r);
  });

  it('le dossier partagé lui-même est remplacé par un lien vers une copie qui a son dossier réservé : dit injoignable', async () => {
    const copy = join(env.root, `copie-${n++}`);
    mkdirSync(join(copy, PROJECT_FILES_DIR), { recursive: true });
    put(join(copy, PROJECT_FILES_DIR), 'b.posprojet', projectFile(ATTACK));
    put(reserved, 'b.posprojet', projectFile('Original'));
    const swap = once(() => {
      renameSync(shared, aside());
      symlinkSync(copy, shared, 'junction');
    });
    const r = await list({
      readHeader: async (p) => {
        swap();
        return readHeaderOf(p);
      },
    });
    expectChanged(r);
  });

  it('inchangé : un dossier réservé qui est déjà un lien au contrôle garde son refus d’avant', async () => {
    rmSync(reserved, { recursive: true });
    put(elsewhere, 'b.posprojet', projectFile(ATTACK));
    symlinkSync(elsewhere, reserved, 'junction');
    const r = await list();
    expect(r.folder).toEqual({
      state: 'unreachable',
      path: reserved,
      message: `Le dossier partagé « ${shared} » est injoignable : « ${PROJECT_FILES_DIR} » n’est pas un dossier ordinaire (c’est un lien ou un fichier) : il n’est pas lu.`,
    });
    expect(r.entries).toEqual([]);
  });
});

describe('le dossier réservé retiré, ou devenu un fichier, pendant la lecture : dit injoignable', () => {
  for (const [label, act] of [
    ['retiré', () => rmSync(reserved, { recursive: true })],
    [
      'remplacé par un fichier',
      () => {
        rmSync(reserved, { recursive: true });
        writeFileSync(reserved, 'pas un dossier');
      },
    ],
    ['mis de côté', () => renameSync(reserved, aside())],
  ] as const) {
    it(label, async () => {
      put(reserved, 'b.posprojet', projectFile('Original'));
      const after = once(act);
      const r = await list({
        readHeader: async (p) => {
          const head = await readHeaderOf(p);
          after();
          return head;
        },
      });
      expectChanged(r);
    });
  }
});

describe('aucun faux refus : un dossier réservé sain dont le contenu change pendant la lecture reste listé', () => {
  /** Dépôt d'une autre personne, fichier réécrit, dates du dossier changées : rien de cela ne change l'identité du dossier. */
  const busyFolder = () => {
    put(reserved, 'd.posprojet', projectFile('Delta'));
    put(reserved, 'a.posprojet', projectFile('Alpha'));
    const t = new Date('2026-10-05T08:00:00.000Z');
    utimesSync(reserved, t, t);
  };
  const cases: readonly [string, () => ReservedIo | undefined][] = [
    ['relevés du produit', () => undefined],
    ['volume sans numéro de fichier (ino 0 aux deux relevés)', NO_INO],
    ['volume sans numéro ni date de création (Node montre 0)', () => io({ stat: () => ({ ino: 0n, birthtimeNs: 0n }) })],
    ['numéro nul au contrôle seulement', () => io({ stat: (_st, call) => (call === 1 ? { ino: 0n } : {}) })],
    ['numéro nul au second relevé seulement', () => io({ stat: (_st, call) => (call === 1 ? {} : { ino: 0n }) })],
    [
      'sans numéro, chemin réel impossible à relever aux deux relevés',
      () =>
        io({
          stat: () => ({ ino: 0n }),
          realpath: () => Promise.reject(Object.assign(new Error('EISDIR: illegal operation on a directory, realpath'), { code: 'EISDIR' })),
        }),
    ],
    [
      'sans numéro, chemin réel impossible à relever au second relevé seulement',
      () =>
        io({
          stat: () => ({ ino: 0n }),
          realpath: (path, call) => (call === 1 ? fsp.realpath(path) : Promise.reject(Object.assign(new Error('EIO: i/o error, realpath'), { code: 'EIO' }))),
        }),
    ],
  ];
  for (const [label, make] of cases) {
    it(label, async () => {
      put(reserved, 'a.posprojet', projectFile('Alpha-ancien'));
      put(reserved, 'b.posprojet', projectFile('Beta'));
      const reservedIo = make();
      const r = await list({ ...(reservedIo ? { reservedIo } : {}), beforeOpen: onlyFor('b.posprojet', once(busyFolder)) });
      expect(r.folder).toEqual({ state: 'ready', path: reserved, message: null });
      expect(projectNames(r)).toContain('Beta');
      expect(r.entries.length).toBeGreaterThanOrEqual(2);
    });
  }

  it('un dossier réservé vide, puis un autre sans fichier de projet : listés vides, jamais injoignables', async () => {
    expect((await list()).folder.state).toBe('ready');
    writeFileSync(join(reserved, 'notes.txt'), 'x');
    const r = await list({ reservedIo: NO_INO() });
    expect(r.folder.state).toBe('ready');
    expect(r.ignored).toBe(1);
  });
});

describe.skipIf(!canLink)('volume sans numéro de fichier : l’échange est vu par la date de création et le chemin réel', () => {
  it.skipIf(!realBirthtime)('lien puis dossier neuf à la même place : autre date de création, dit injoignable', async () => {
    put(reserved, 'b.posprojet', projectFile('Original'));
    put(elsewhere, 'b.posprojet', projectFile(ATTACK));
    const swap = once(reservedToLink);
    const r = await list({
      reservedIo: NO_INO(),
      readHeader: async (p) => {
        swap();
        const head = await readHeaderOf(p);
        rmSync(reserved);
        // Le dossier neuf naît après le premier relevé : sa date de création diffère (au-delà de la granularité du système).
        await new Promise((done) => setTimeout(done, 20));
        mkdirSync(reserved);
        return head;
      },
    });
    expectChanged(r);
  });

  it('ni numéro ni date de création : le dossier partagé remplacé par un lien vers une copie est vu par le chemin réel', async () => {
    const copy = join(env.root, `copie-${n++}`);
    mkdirSync(join(copy, PROJECT_FILES_DIR), { recursive: true });
    put(join(copy, PROJECT_FILES_DIR), 'b.posprojet', projectFile(ATTACK));
    put(reserved, 'b.posprojet', projectFile('Original'));
    const swap = once(() => {
      renameSync(shared, aside());
      symlinkSync(copy, shared, 'junction');
    });
    const r = await list({
      reservedIo: io({ stat: () => ({ ino: 0n, birthtimeNs: 0n }) }),
      readHeader: async (p) => {
        swap();
        return readHeaderOf(p);
      },
    });
    expectChanged(r);
  });
});

describe('limite dite (aucun volume connu) : sans numéro ni date de création, Node montrant ctime à la place', () => {
  it('un dépôt pendant la lecture change ctime : le dossier est dit injoignable, le message dit de réessayer, et la liste suivante passe', async () => {
    put(reserved, 'b.posprojet', projectFile('Beta'));
    // Le dépôt d'une autre personne pendant la lecture change ctime : joué par une « date de création » qui diffère d'un relevé à l'autre.
    const r = await list({
      reservedIo: io({ stat: (st, call) => ({ ino: 0n, birthtimeNs: st.ctimeNs + BigInt(call) }) }),
      beforeOpen: onlyFor('b.posprojet', once(() => put(reserved, 'd.posprojet', projectFile('Delta')))),
    });
    expect(r.folder.state).toBe('unreachable');
    expect(r.folder.message).toMatch(/Réessayez dans un moment/);
    const again = await list({ reservedIo: io({ stat: (st) => ({ ino: 0n, birthtimeNs: st.ctimeNs }) }) });
    expect(again.folder.state).toBe('ready');
    expect(projectNames(again)).toEqual(['Beta', 'Delta']);
  });
});

describe('relevé du contrôle', () => {
  it('identité relevée sans suivre de lien, en bigint (numéro exact au-delà de 2^53), chemin réel non relevé quand le numéro existe', async () => {
    const state = await inspectReserved(app.requireSession().db);
    const st = lstatSync(reserved, { bigint: true });
    expect(state).toEqual({ kind: 'ready', folder: shared, path: reserved, identity: { dev: st.dev, ino: st.ino, birthtimeNs: st.birthtimeNs, real: null } });
    if (state.kind === 'ready') expect([typeof state.identity.dev, typeof state.identity.ino]).toEqual(['bigint', 'bigint']);
  });
  it('volume sans numéro : le chemin réel est relevé dès le contrôle', async () => {
    const state = await inspectReserved(app.requireSession().db, NO_INO());
    expect(state).toMatchObject({ kind: 'ready', identity: { ino: 0n, real: await fsp.realpath(reserved) } });
  });
});

describe('dossier réservé hors de sa place (jonction suivie par Node, revue de D229-DOSSIER-RESERVE R1)', () => {
  // Sous Windows, une jonction dont la cible n'est pas de la forme « lettre de lecteur » (\??\Volume{…}\…) n'est pas
  // vue comme un lien : lstat la suit et rend un dossier. Joué ici en injectant le chemin réel du dossier réservé.
  const ailleurs = () => join(dirname(shared), `ailleurs-${Math.random().toString(36).slice(2)}`);
  it('chemin réel du dossier réservé ailleurs que sous le dossier partagé : dit injoignable, aucune entrée', async () => {
    put(reserved, 'b.posprojet', projectFile('Original'));
    const autre = ailleurs();
    const placeOf = (p: string) => (p === reserved ? Promise.resolve(join(autre, PROJECT_FILES_DIR)) : fsp.realpath(p));
    const state = await inspectReserved(app.requireSession().db, { ...io(), placeOf });
    expect(state).toMatchObject({ kind: 'unreachable', message: expect.stringMatching(/n’est pas un dossier ordinaire/) });
    const r = await list({ reservedIo: { ...io(), placeOf } });
    expect(r.folder.state).toBe('unreachable');
    expect(projectNames(r)).toEqual([]);
  });
  it('même place à la casse près : acceptée sous Windows et macOS, refusée ailleurs (systèmes sensibles à la casse)', async () => {
    const placeOf = async (p: string) => (p === reserved ? (await fsp.realpath(p)).toUpperCase() : (await fsp.realpath(p)).toLowerCase());
    expect((await inspectReserved(app.requireSession().db, { ...io(), placeOf, platform: 'win32' })).kind).toBe('ready');
    expect((await inspectReserved(app.requireSession().db, { ...io(), placeOf, platform: 'darwin' })).kind).toBe('ready');
    expect((await inspectReserved(app.requireSession().db, { ...io(), placeOf, platform: 'linux' })).kind).toBe('unreachable');
  });
  it('macOS : chemin réel rendu par le disque en forme décomposée (NFD, volume HFS+) : prêt sous macOS, injoignable ailleurs (D-231)', async () => {
    const disk = '/Volumes/\u00c9quipe-Donn\u00e9es';
    const placeOf = async (p: string) => (p === reserved ? onFakeDisk(disk, await fsp.realpath(p)).normalize('NFD') : onFakeDisk(disk, await fsp.realpath(p)));
    expect((await inspectReserved(app.requireSession().db, { ...io(), placeOf, platform: 'darwin' })).kind).toBe('ready');
    expect((await inspectReserved(app.requireSession().db, { ...io(), placeOf, platform: 'linux' })).kind).toBe('unreachable');
    expect((await inspectReserved(app.requireSession().db, { ...io(), placeOf, platform: 'win32' })).kind).toBe('unreachable');
  });
  it('chemin réel impossible à relever : pas de refus (jamais un faux « injoignable »)', async () => {
    const placeOf = () => Promise.reject(Object.assign(new Error('EIO: i/o error, realpath'), { code: 'EIO' }));
    expect((await inspectReserved(app.requireSession().db, { ...io(), placeOf })).kind).toBe('ready');
  });
  it('dossier sain, relevés de Node : à sa place', async () => {
    expect((await inspectReserved(app.requireSession().db)).kind).toBe('ready');
  });
  // Windows réel seulement (seconde recette ciblée) : vraie jonction vers le chemin de volume du dossier visé
  // (« \\?\Volume{…}\… », que Node ne voit pas comme un lien). Sans chemin de volume ou sans jonction possible sur ce
  // poste : ignoré avec son motif (sonde), jamais réussi à vide.
  it.runIf(process.platform === 'win32')('Windows : jonction vers un chemin de volume à la place du dossier réservé : dite injoignable', async (ctx) => {
    const { spawnSync } = await import('node:child_process');
    const cible = join(dirname(shared), `cible-volume-${Math.random().toString(36).slice(2)}`);
    mkdirSync(cible);
    put(cible, 'b.posprojet', projectFile('Piratage-volume'));
    const lettre = cible.slice(0, 3);
    const vol = spawnSync('mountvol', [lettre, '/L'], { encoding: 'utf8' }).stdout?.trim() ?? '';
    if (!/^\\\\\?\\Volume\{[0-9a-fA-F-]+\}\\$/.test(vol)) ctx.skip(`chemin de volume de ${lettre} introuvable (mountvol : « ${vol.slice(0, 80)} »)`);
    const viaVolume = vol + cible.slice(3);
    rmSync(reserved, { recursive: true, force: true });
    const mk = spawnSync('cmd', ['/d', '/c', 'mklink', '/J', reserved, viaVolume], { encoding: 'utf8' });
    if (mk.status !== 0) ctx.skip(`jonction vers un chemin de volume impossible sur ce poste (mklink : ${`${mk.stdout}${mk.stderr}`.trim().slice(0, 120)})`);
    try {
      expect((await fsp.lstat(reserved)).isDirectory()).toBe(true); // Node la suit : sans le contrôle de place, elle passerait
      const r = await list();
      expect(r.folder.state).toBe('unreachable');
      expect(projectNames(r)).toEqual([]);
    } finally {
      // `rmdir` retire la jonction elle-même, jamais le contenu de sa cible.
      spawnSync('cmd', ['/d', '/c', 'rmdir', reserved], { encoding: 'utf8' });
    }
  });
});

describe('volume sans numéro ni date de création : le dossier réservé remplacé par un fichier après la lecture reste vu', () => {
  it('un fichier n’est pas un dossier : dit injoignable, même si rien d’autre ne le distingue', async () => {
    put(reserved, 'b.posprojet', projectFile('Original'));
    const after = once(() => {
      renameSync(reserved, aside());
      writeFileSync(reserved, 'pas un dossier');
    });
    const r = await list({
      reservedIo: io({ stat: () => ({ ino: 0n, birthtimeNs: 0n }) }),
      readHeader: async (p) => {
        const head = await readHeaderOf(p);
        after();
        return head;
      },
    });
    expectChanged(r);
  });
});

describe('volume changé au second relevé (numéro de volume différent) : dit injoignable', () => {
  it('même numéro de fichier sur un autre volume', async () => {
    put(reserved, 'b.posprojet', projectFile('Original'));
    const r = await list({ reservedIo: io({ stat: (st, call) => (call === 1 ? {} : { dev: st.dev + 1n }) }) });
    expectChanged(r);
  });
});

describe('règle de comparaison (`sameReserved`), relevés écrits à la main', () => {
  const base: ReservedIdentity = { dev: 7n, ino: 2n ** 60n + 1n, birthtimeNs: 1_000n, real: null };
  const cases: readonly [string, Partial<ReservedIdentity>, Partial<ReservedIdentity>, boolean][] = [
    ['même volume, même numéro', {}, {}, true],
    ['numéros qui ne diffèrent qu’au-delà de 2^53 (exacts en bigint, confondus en nombre)', {}, { ino: 2n ** 60n + 2n }, false],
    ['autre volume', {}, { dev: 8n }, false],
    ['autre volume, sans numéro', { ino: 0n }, { dev: 8n }, false],
    ['numéro non nul aux deux relevés : ni la date de création ni le chemin réel ne comptent', { real: '/p/r' }, { birthtimeNs: 2_000n, real: '/q/r' }, true],
    ['sans numéro : même date de création, même chemin réel', { ino: 0n, real: '/p/r' }, { ino: 0n, real: '/p/r' }, true],
    ['sans numéro : autre date de création', { ino: 0n, real: '/p/r' }, { ino: 0n, real: '/p/r', birthtimeNs: 2_000n }, false],
    ['sans numéro : autre chemin réel', { ino: 0n, real: '/p/r' }, { ino: 0n, real: '/q/r' }, false],
    ['sans numéro : chemin réel manquant au second relevé, non comparé', { ino: 0n, real: '/p/r' }, { ino: 0n, real: null }, true],
    ['sans numéro : chemin réel manquant au contrôle, non comparé', { ino: 0n, real: null }, { ino: 0n, real: '/q/r' }, true],
    ['sans numéro au second relevé seulement : règle sans numéro (même date de création)', {}, { ino: 0n, real: '/p/r' }, true],
    ['sans numéro au contrôle seulement : règle sans numéro (autre date de création)', { ino: 0n }, { ino: 5n, birthtimeNs: 2_000n }, false],
  ];
  for (const [label, a, b, same] of cases) {
    it(`${label} : ${same ? 'même dossier' : 'pas le même'}`, () => {
      expect(sameReserved({ ...base, ...a }, { ...base, ...a, ...b })).toBe(same);
    });
  }
});

describe('sauts dits', () => {
  it.skipIf(canLink)(`NOTE : les essais qui posent un lien de dossier sont sautés ici, ce poste refuse d’en créer (${linkRefusal ?? 'sans objet'})`, () => {
    expect(linkRefusal).not.toBeNull();
  });
  it.skipIf(realBirthtime || !canLink)('NOTE : le volume des essais ne donne pas de vraie date de création : l’essai « lien puis dossier neuf » sans numéro est sauté', () => {
    expect(realBirthtime).toBe(false);
  });
});
