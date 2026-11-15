/**
 * F2 (UC-42) — la liste du dossier partagé lit chaque en-tête par la **même ouverture sûre** que l'aperçu (`read.ts`
 * `openRegularFile`, D-226) : le fichier lui-même (dernier élément du chemin) n'est pas lu à travers un lien, même sans
 * `O_NOFOLLOW`, **sauf** l'échange vers une cible de même taille et de même date sous Windows (risque résiduel ratifié,
 * D-227 point 1, essai « limite connue » dans son bloc à part). Le dossier réservé remplacé par un lien ou une jonction est
 * traité par D229-DOSSIER-RESERVE (décision du propriétaire sur D-226 point 7, option (a) ; essais dans
 * `d229-dossier-reserve.test.ts`) : aucun essai ici ne le prétend. Décision du propriétaire D-227 point 2
 * (« Corriger ») : avant le correctif, sous Windows (`constants.O_NOFOLLOW` absent), un fichier remplacé, entre le parcours
 * du dossier et l'ouverture, par un lien vers un autre fichier faisait afficher dans la liste l'en-tête de la cible.
 * Ce cas est joué ici sous Linux par l'injection `noFollow: 0` de la liste et de son lecteur d'en-tête (jamais par une
 * variable d'environnement). Les espions de `node:fs/promises` laissent passer chaque appel au vrai système de fichiers,
 * sauf dans un essai dit, qui fait refuser une ouverture (EACCES, EPERM, ENOENT) pour éprouver le traitement des erreurs du
 * système, hors d'atteinte par les droits quand l'essai tourne en super-utilisateur. Une entrée refusée est **ignorée et
 * comptée**, la liste ne tombe pas.
 * Fichiers du projet écrits à la main (en-tête non signé) ; un espace réel, rien d'autre.
 * Sous Windows sans le droit de créer un lien (EPERM), les essais qui en posent un sont sautés et le disent.
 */
import { createHash } from 'node:crypto';
import { constants, existsSync, lstatSync, lutimesSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import * as fsp from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { listProjectFiles, NotRegularFile, readHeaderOf, type ListInternals } from '../../src/backend/modules/projectfile/list';
import { PROJECT_FILES_DIR, PROJECT_FILE_FORMAT, PROJECT_FILE_FORMAT_VERSION } from '../../src/core/contracts/project-file';
import { testEnv, type TestEnv } from '../helpers/backend';

vi.mock('node:fs/promises', { spy: true });

/** Cas de Windows : pas de drapeau « ne pas suivre de lien » à l'ouverture. */
const WINDOWS = { noFollow: 0 } as const;
const hasNoFollow = constants.O_NOFOLLOW !== undefined;
const hasProcFd = existsSync('/proc/self/fd');

/** Sonde : sous Windows, créer un lien symbolique demande un droit (mode développeur ou administrateur) ; sans lui, EPERM. */
const linkRefusal = ((): string | null => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-liste-lien-sonde-'));
  try {
    writeFileSync(join(dir, 'cible'), '');
    symlinkSync(join(dir, 'cible'), join(dir, 'lien'));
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

/** Titres des essais qui exigent `O_NOFOLLOW` : la NOTE de saut les cite tous (un seul relevé, aucun oubli possible). */
const needsNoFollow: string[] = [];
/** Essai sauté là où `O_NOFOLLOW` n'existe pas (Windows) ; même convention que `tests/unit/bounded-file.test.ts:23`. */
const itWithNoFollow = (title: string, fn: () => Promise<void>) => {
  needsNoFollow.push(title);
  return it.skipIf(!hasNoFollow)(title, fn);
};

/** Fichier du projet bien formé (en-tête du contrat, longueur et code de contrôle exacts du corps) ; `name` : nom du projet. */
function projectFile(name: string, bodyText = '{"x":1}'): Buffer {
  const body = Buffer.from(bodyText);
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

/** Fichier bien formé d'exactement `size` octets (corps allongé) : sert à imiter le relevé d'un lien. */
function projectFileOfSize(name: string, size: number): Buffer {
  for (let n = 0; n < size; n++) {
    const file = projectFile(name, JSON.stringify({ x: 'a'.repeat(n) }));
    if (file.length === size) return file;
    if (file.length > size) break;
  }
  throw new Error(`Aucun fichier bien formé de ${size} octets.`);
}

/** Noms de projet de même longueur : un échange vers la cible ne change pas la taille du fichier. */
const ORIGINAL = 'Original';
const CIBLE = 'Piratage';

let env: TestEnv;
let app: BackendApp;
let reserved = '';
let elsewhere = '';
let n = 0;

beforeAll(async () => {
  env = testEnv();
  app = env.makeApp({ defaultUserName: 'Marie' });
  await app.call('workspace.create', { directory: join(env.root, 'espaces', 'Marie'), name: 'Espace de Marie' });
  const shared = join(env.root, 'partage');
  reserved = join(shared, PROJECT_FILES_DIR);
  mkdirSync(reserved, { recursive: true });
  await app.call('documents.setFolder', { folderPath: shared });
  elsewhere = join(env.root, 'ailleurs');
  mkdirSync(elsewhere);
}, 60_000);
afterAll(() => env?.cleanup());
beforeEach(() => {
  // Chaque essai part d'un dossier réservé vide.
  for (const name of readdirSync(reserved)) rmSync(join(reserved, name), { recursive: true, force: true });
});

const put = (name: string, bytes: Buffer): string => {
  const path = join(reserved, name);
  writeFileSync(path, bytes);
  return path;
};
/** Cible hors du dossier réservé : si son en-tête apparaît dans la liste, c'est qu'un lien a été suivi. */
const target = (bytes: Buffer, date?: Date): string => {
  const path = join(elsewhere, `cible-${n++}.posprojet`);
  writeFileSync(path, bytes);
  if (date) utimesSync(path, date, date);
  return path;
};
const swapToLink = (path: string, to: string) => () => {
  rmSync(path);
  symlinkSync(to, path);
};
const list = (internals: ListInternals = {}) => listProjectFiles(app.requireSession(), internals);
const projectNames = (r: Awaited<ReturnType<typeof list>>) => r.entries.map((e) => e.summary?.name);
/** Crochet de la liste déclenché pour le seul fichier `name`. */
const onlyFor = (name: string, act: () => void) => (path: string) => {
  if (basename(path) === name) act();
};
const refusal = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
const t1 = new Date('2026-10-03T08:00:00.000Z');
const t2 = new Date('2026-10-04T08:00:00.000Z');

describe('F2 — la liste sans O_NOFOLLOW (cas de Windows) : contrôles', () => {
  it('un fichier sain est listé avec son en-tête, sous le drapeau de la plate-forme comme sans lui', async () => {
    put('sain.posprojet', projectFile(ORIGINAL));
    for (const internals of [{}, WINDOWS]) {
      const r = await list(internals);
      expect(r.entries).toHaveLength(1);
      expect(r.entries[0]).toMatchObject({ fileName: 'sain.posprojet', status: 'ok', size: projectFile(ORIGINAL).length, summary: { name: ORIGINAL } });
      expect(r.ignored).toBe(0);
    }
  });
  it('une erreur du système à l’ouverture garde son traitement : droits refusés (EACCES, EPERM) « unreadable », disparu (ENOENT) ignoré', async () => {
    // Seul essai où l'espion de `open` refuse (pour le seul fichier « ferme ») : en super-utilisateur, un fichier sans droit s'ouvre.
    const real = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
    const spy = vi.mocked(fsp.open);
    for (const [code, status] of [['EACCES', 'unreadable'], ['EPERM', 'unreadable'], ['ENOENT', null]] as const) {
      for (const internals of [{}, WINDOWS]) {
        put('sain.posprojet', projectFile(ORIGINAL));
        put('ferme.posprojet', projectFile(ORIGINAL));
        spy.mockImplementation(((path: Parameters<typeof real.open>[0], ...rest: unknown[]) =>
          basename(String(path)) === 'ferme.posprojet' ? Promise.reject(Object.assign(new Error(code), { code })) : (real.open as (...a: unknown[]) => unknown)(path, ...rest)) as typeof real.open);
        let r: Awaited<ReturnType<typeof list>>;
        try {
          r = await list(internals);
        } finally {
          spy.mockImplementation(real.open);
        }
        expect(r.folder.state).toBe('ready');
        expect(r.entries.find((e) => e.fileName === 'sain.posprojet')).toMatchObject({ status: 'ok', summary: { name: ORIGINAL } });
        const closed = r.entries.find((e) => e.fileName === 'ferme.posprojet');
        if (status === null) {
          expect(closed).toBeUndefined();
          expect(r.ignored).toBe(1);
        } else {
          expect(closed).toMatchObject({ status, size: 0, summary: null, signature: null });
          expect(r.ignored).toBe(0);
        }
      }
    }
  });
  it('la cible, lue directement sans O_NOFOLLOW, serait acceptée : les refus qui suivent viennent du lien', async () => {
    const head = await readHeaderOf(target(projectFile(CIBLE)), WINDOWS);
    expect(Buffer.from(head.bytes).toString('utf8')).toContain(`"name":"${CIBLE}"`);
  });
});

/** Appels de `open` de `node:fs/promises` (espion) sur le fichier `name`, depuis le dernier `mockClear`. */
const opensOf = (name: string) => vi.mocked(fsp.open).mock.calls.filter(([p]) => basename(String(p)) === name);

describe.skipIf(!canLink)('F2 — la liste sans O_NOFOLLOW (cas de Windows) : un lien n’est pas suivi (hors la limite connue, bloc suivant)', () => {
  it('lien présent au parcours : ignoré et compté, le lecteur d’en-tête le refuse sans le suivre', async () => {
    const to = target(projectFile(CIBLE));
    put('sain.posprojet', projectFile(ORIGINAL));
    symlinkSync(to, join(reserved, 'lien.posprojet'));
    vi.mocked(fsp.open).mockClear();
    const r = await list(WINDOWS);
    expect(projectNames(r)).toEqual([ORIGINAL]);
    expect(r.ignored).toBe(1);
    expect(await refusal(readHeaderOf(join(reserved, 'lien.posprojet'), WINDOWS))).toBeInstanceOf(NotRegularFile);
    // « Sans le suivre » : le lien n'est jamais ouvert, ni par la liste ni par le lecteur d'en-tête (refus au relevé).
    expect(opensOf('lien.posprojet')).toEqual([]);
    expect(opensOf('sain.posprojet').length).toBeGreaterThan(0); // contrôle : l'espion voit bien les ouvertures de la liste
  });

  it('même un lien dont le relevé imite la cible (même taille, même date) est refusé avant l’ouverture', async () => {
    // Le contenu d'un lien fait sa taille au relevé : un chemin relatif allongé (« ./ » répétés) l'amène à celle d'un fichier bien formé.
    const mimic = join(reserved, 'imite-lien.posprojet');
    symlinkSync(`${'./'.repeat(600)}imite.posprojet`, mimic);
    const to = join(reserved, 'imite.posprojet');
    writeFileSync(to, projectFileOfSize(CIBLE, lstatSync(mimic).size));
    utimesSync(to, t1, t1);
    lutimesSync(mimic, t1, t1);
    // Précondition : le relevé du lien et celui de la cible coïncident (le recoupement du descripteur ne verrait rien).
    expect([lstatSync(mimic).isSymbolicLink(), lstatSync(mimic).size, lstatSync(mimic).mtimeMs]).toEqual([true, statSync(to).size, statSync(to).mtimeMs]);
    expect(await refusal(readHeaderOf(mimic, WINDOWS))).toBeInstanceOf(NotRegularFile);
  });

  it('lien posé après le relevé de la liste, avant la lecture de l’en-tête : ignoré, l’en-tête de la cible n’apparaît pas', async () => {
    const to = target(projectFile(CIBLE));
    put('sain.posprojet', projectFile(ORIGINAL));
    const victim = put('victime.posprojet', projectFile(ORIGINAL));
    const swap = swapToLink(victim, to);
    const r = await list({
      readHeader: async (path) => {
        if (basename(path) === 'victime.posprojet') swap();
        return readHeaderOf(path, WINDOWS);
      },
    });
    expect(projectNames(r)).toEqual([ORIGINAL]);
    expect(projectNames(r)).not.toContain(CIBLE);
    expect(r.ignored).toBe(1);
  });

  it('lien posé entre le relevé et l’ouverture : ignoré (recoupement sans O_NOFOLLOW, refus à l’ouverture avec), la liste ne tombe pas', async () => {
    for (const internals of [{}, WINDOWS]) {
      const to = target(projectFile(`${CIBLE}-autre-taille`));
      put('sain.posprojet', projectFile(ORIGINAL));
      const victim = put('victime.posprojet', projectFile(ORIGINAL));
      const r = await list({ ...internals, beforeOpen: onlyFor('victime.posprojet', swapToLink(victim, to)) });
      expect(r.folder.state).toBe('ready');
      expect(projectNames(r)).toEqual([ORIGINAL]);
      expect(r.entries.map((e) => e.fileName)).toEqual(['sain.posprojet']);
      expect(r.ignored).toBe(1);
      rmSync(victim);
    }
  });

  it('sans O_NOFOLLOW : un échange vers une cible de même taille mais d’une autre date est ignoré (date recoupée)', async () => {
    const victim = put('victime.posprojet', projectFile(ORIGINAL));
    utimesSync(victim, t1, t1);
    const to = target(projectFile(CIBLE), t2);
    expect(statSync(to).size).toBe(statSync(victim).size);
    const r = await list({ ...WINDOWS, beforeOpen: onlyFor('victime.posprojet', swapToLink(victim, to)) });
    expect(projectNames(r)).toEqual([]);
    expect(r.ignored).toBe(1);
  });

  it('sans O_NOFOLLOW : un échange vers une cible d’une autre taille mais de même date est ignoré (taille recoupée)', async () => {
    const victim = put('victime.posprojet', projectFile(ORIGINAL));
    utimesSync(victim, t1, t1);
    const to = target(projectFile(`${CIBLE}!`), t1);
    expect(statSync(to).size).not.toBe(statSync(victim).size);
    const r = await list({ ...WINDOWS, beforeOpen: onlyFor('victime.posprojet', swapToLink(victim, to)) });
    expect(projectNames(r)).toEqual([]);
    expect(r.ignored).toBe(1);
  });

  it.skipIf(!hasProcFd)('aucun descripteur ne reste ouvert après un refus (recoupement, type sur le descripteur, relevé)', async () => {
    const open = () => readdirSync('/proc/self/fd').length;
    const dir = join(elsewhere, `dossier-${n++}`);
    mkdirSync(dir);
    const before = open();
    for (let i = 0; i < 20; i++) {
      // Recoupement : cible d'une autre taille, descripteur ouvert puis fermé, second relevé : un lien.
      const a = put(`fd-cible-${i}.posprojet`, projectFile(ORIGINAL));
      expect(await refusal(readHeaderOf(a, { ...WINDOWS, beforeOpen: swapToLink(a, target(projectFile(`${CIBLE}-${i}-autre`))) }))).toBeInstanceOf(NotRegularFile);
      // Type sur le descripteur : un lien vers un dossier posé dans l'intervalle (l'ouverture d'un dossier réussit sous Linux).
      const b = put(`fd-dossier-${i}.posprojet`, projectFile(ORIGINAL));
      expect(await refusal(readHeaderOf(b, { ...WINDOWS, beforeOpen: swapToLink(b, dir) }))).toBeInstanceOf(NotRegularFile);
      // Fichier réécrit à chaque essai : deux ouvertures, deux fermetures, puis le refus.
      const c = put(`fd-reecrit-${i}.posprojet`, projectFile(ORIGINAL));
      let size = 0;
      expect(await refusal(readHeaderOf(c, { ...WINDOWS, beforeOpen: () => writeFileSync(c, projectFile(ORIGINAL, JSON.stringify({ x: 'b'.repeat(++size) }))) }))).toBeInstanceOf(NotRegularFile);
    }
    // Par la liste aussi : chaque entrée échangée est refusée, ignorée, et son descripteur fermé.
    for (const name of readdirSync(reserved)) rmSync(join(reserved, name), { recursive: true, force: true });
    for (let i = 0; i < 20; i++) put(`liste-${i}.posprojet`, projectFile(ORIGINAL));
    const others = Array.from({ length: 20 }, (_, i) => target(projectFile(`${CIBLE}-liste-${i}`)));
    const r = await list({ ...WINDOWS, beforeOpen: (path) => swapToLink(path, others[Number(/liste-(\d+)/.exec(basename(path))![1])]!)() });
    expect(r.entries).toEqual([]);
    expect(r.ignored).toBe(20);
    expect(open()).toBeLessThanOrEqual(before + 2);
  });
});

describe.skipIf(!canLink)('F2 — limite connue sans O_NOFOLLOW (risque résiduel ratifié, D-227 point 1) : le jumeau passe', () => {
  it('limite connue sans O_NOFOLLOW (Windows) : un échange dans l’intervalle vers une cible de même taille et même date n’est pas vu', async () => {
    // Risque résiduel ratifié par le propriétaire (D-227 point 1), écrit dans `read.ts` (`openRegularFile`) : le recoupement
    // n'utilise pas le numéro de nœud (instable sur FAT32 et exFAT). La liste le partage avec l'aperçu.
    const victim = put('jumeau.posprojet', projectFile(ORIGINAL));
    utimesSync(victim, t1, t1);
    const twin = target(projectFile(CIBLE), t1);
    expect([statSync(twin).size, statSync(twin).mtimeMs]).toEqual([statSync(victim).size, statSync(victim).mtimeMs]);
    const r = await list({ ...WINDOWS, beforeOpen: onlyFor('jumeau.posprojet', swapToLink(victim, twin)) });
    expect(projectNames(r)).toEqual([CIBLE]);
  });

  itWithNoFollow('là où O_NOFOLLOW existe, la liste le garde sans injection : le même échange vers le jumeau est refusé à l’ouverture', async () => {
    const victim = put('jumeau.posprojet', projectFile(ORIGINAL));
    utimesSync(victim, t1, t1);
    const twin = target(projectFile(CIBLE), t1);
    const r = await list({ beforeOpen: onlyFor('jumeau.posprojet', swapToLink(victim, twin)) });
    expect(projectNames(r)).toEqual([]);
    expect(r.ignored).toBe(1);
    // Refus par l'ouverture même (le lien n'est pas suivi), pas par le recoupement.
    const again = put('jumeau-2.posprojet', projectFile(ORIGINAL));
    utimesSync(again, t1, t1);
    expect(await refusal(readHeaderOf(again, { beforeOpen: swapToLink(again, twin) }))).toMatchObject({ code: 'ELOOP' });
  });
});

describe('F2 — la liste sans O_NOFOLLOW (cas de Windows) : un fichier réécrit', () => {
  it('réécrit une fois entre le relevé et l’ouverture (taille, puis date seule) : relu au second relevé, listé avec son nouvel en-tête', async () => {
    const path = put('reecrit.posprojet', projectFile(ORIGINAL));
    let calls = 0;
    const r = await list({ ...WINDOWS, beforeOpen: onlyFor('reecrit.posprojet', () => calls++ === 0 && writeFileSync(path, projectFile('Nouveau nom plus long'))) });
    expect(projectNames(r)).toEqual(['Nouveau nom plus long']);
    expect(calls).toBe(2);

    utimesSync(path, t1, t1);
    let touches = 0;
    const s = await list({ ...WINDOWS, beforeOpen: onlyFor('reecrit.posprojet', () => touches++ === 0 && utimesSync(path, t2, t2)) });
    expect(projectNames(s)).toEqual(['Nouveau nom plus long']);
    expect(s.ignored).toBe(0);
    expect(touches).toBe(2);
  });

  it('réécrit à chaque essai : ignoré et compté après le second relevé (jamais plus de deux ouvertures), les autres restent listés', async () => {
    put('sain.posprojet', projectFile(ORIGINAL));
    const path = put('reecrit.posprojet', projectFile(ORIGINAL));
    let calls = 0;
    const r = await list({ ...WINDOWS, beforeOpen: onlyFor('reecrit.posprojet', () => writeFileSync(path, projectFile(`${ORIGINAL}${'!'.repeat(++calls)}`))) });
    expect(projectNames(r)).toEqual([ORIGINAL]);
    expect(r.ignored).toBe(1);
    expect(calls).toBe(2);
  });

  itWithNoFollow('avec le drapeau de la plate-forme : aucun recoupement, un fichier réécrit dans l’intervalle est lu dès la première ouverture (Linux, macOS inchangés)', async () => {
    const path = put('reecrit.posprojet', projectFile(ORIGINAL));
    let calls = 0;
    const r = await list({ beforeOpen: onlyFor('reecrit.posprojet', () => (calls++, writeFileSync(path, projectFile(`Réécrit ${calls}`)))) });
    expect(projectNames(r)).toEqual(['Réécrit 1']);
    expect(calls).toBe(1);
  });
});

/** Appel réel du produit, sans aucune injection dans la liste ni dans son lecteur d'en-tête. */
const productList = async () => (await (app.call as (m: string, p?: unknown) => Promise<any>).call(app, 'projectfile.list', {})) as Awaited<ReturnType<typeof list>>;

describe('F2 — le chemin réel du produit (`projectfile.list`, sans aucune injection)', () => {
  // Joué partout, Windows compris (drapeau de la plate-forme tel qu'il est) : l'échange se fait dans l'espion de `open`, juste
  // avant la vraie ouverture, donc entre le relevé de l'ouverture sûre et l'ouverture, sans rien injecter dans le produit.
  it.skipIf(!canLink)('un lien posé entre le relevé et l’ouverture est ignoré, l’en-tête de la cible n’apparaît pas (O_NOFOLLOW là où il existe, recoupement sous Windows)', async () => {
    const real = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
    const spy = vi.mocked(fsp.open);
    put('sain.posprojet', projectFile(ORIGINAL));
    const victim = put('victime.posprojet', projectFile(ORIGINAL));
    const swap = swapToLink(victim, target(projectFile(`${CIBLE}-autre-taille`)));
    let swapped = 0;
    spy.mockImplementation(((path: Parameters<typeof real.open>[0], ...rest: unknown[]) => {
      if (basename(String(path)) === 'victime.posprojet' && swapped++ === 0) swap();
      return (real.open as (...a: unknown[]) => unknown)(path, ...rest);
    }) as typeof real.open);
    let r: Awaited<ReturnType<typeof list>>;
    try {
      r = await productList();
    } finally {
      spy.mockImplementation(real.open);
    }
    expect(swapped).toBeGreaterThan(0); // contrôle : l'échange a bien eu lieu, dans l'ouverture du produit
    expect(r.folder.state).toBe('ready');
    expect(projectNames(r)).toEqual([ORIGINAL]);
    expect(r.entries.map((e) => e.fileName)).toEqual(['sain.posprojet']);
    expect(r.ignored).toBe(1);
  });

  itWithNoFollow('relevé sans suivre de lien, puis ouverture avec O_NOFOLLOW de chaque en-tête lu', async () => {
    const path = put('sain.posprojet', projectFile(ORIGINAL));
    vi.mocked(fsp.open).mockClear();
    vi.mocked(fsp.lstat).mockClear();
    const r = await productList();
    expect(projectNames(r)).toEqual([ORIGINAL]);
    /** Appels d'un espion sur ce fichier, avec leur rang parmi tous les appels d'espions du fichier d'essai. */
    const callsOn = (spy: { mock: { calls: unknown[][]; invocationCallOrder: number[] } }) =>
      spy.mock.calls.map((args, i) => ({ args, order: spy.mock.invocationCallOrder[i]! })).filter(({ args }) => basename(String(args[0])) === 'sain.posprojet');
    const opens = callsOn(vi.mocked(fsp.open));
    expect(opens).toHaveLength(1);
    expect(Number(opens[0]!.args[1]) & constants.O_NOFOLLOW).toBe(constants.O_NOFOLLOW);
    // Le relevé de la liste (tri par date) puis celui de l'ouverture sûre, chacun sans suivre de lien, tous deux avant l'ouverture.
    const lstats = callsOn(vi.mocked(fsp.lstat));
    expect(lstats).toHaveLength(2);
    expect(lstats[1]!.order).toBeLessThan(opens[0]!.order);
    rmSync(path);
  });
});

describe('F2 — sauts dits', () => {
  it.skipIf(canLink)(`NOTE : les essais qui posent un lien sont sautés ici, ce poste refuse d’en créer (${linkRefusal ?? 'sans objet'} : droit absent sous Windows)`, () => {
    expect(linkRefusal).not.toBeNull();
  });
  // Les titres sont relevés par `itWithNoFollow` à la collecte des blocs ci-dessus : la NOTE nomme chacun des essais sautés.
  it.skipIf(hasNoFollow)(`NOTE : ${needsNoFollow.length} essais exigent O_NOFOLLOW et sont sautés ici, le drapeau n’existe pas (Windows) : ${needsNoFollow.map((t) => `« ${t} »`).join(' ; ')}`, () => {
    expect(constants.O_NOFOLLOW).toBeUndefined();
    expect(needsNoFollow.length).toBeGreaterThan(0);
  });
  it.skipIf(hasProcFd)('NOTE : le compte des descripteurs est sauté ici, /proc/self/fd n’existe pas', () => {
    expect(existsSync('/proc/self/fd')).toBe(false);
  });
});
