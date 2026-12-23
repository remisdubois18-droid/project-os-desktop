/**
 * D229-LIEN-BORNE (UC-23, UC-26) — ouverture « sans suivre de lien » de `readBoundedFile` et de la copie en flux des
 * documents (`openNoFollowSync`, `documents/service.ts` `copyToNewFile`). Sous Windows `constants.O_NOFOLLOW` n'existe
 * pas : avant le correctif, `noFollow` n'y avait aucun effet et l'ouverture suivait un lien posé à la place du fichier
 * (revue d'ORCH : une version OneNote était créée depuis le fichier visé par le lien). Le cas de Windows est joué ici sous
 * Linux par injection (`flag: 0`, en paramètre ou par `NO_FOLLOW_OPEN`), sans aucune variable d'environnement ; le dernier
 * bloc rejoue Node tel qu'il est sous Windows (`constants.O_NOFOLLOW` absent, `vi.doMock`) pour éprouver la détection par
 * défaut. Les descripteurs sont suivis par les espions de `node:fs` (`vi.mock(…, { spy: true })`, convention de
 * `bounded-file.test.ts`). Sous Windows sans le droit de créer un lien (EPERM : ni mode développeur, ni administrateur),
 * les essais qui en posent un sont sautés et le disent (même sonde que `f1a-lecture-lien-windows.test.ts`).
 */
import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_FOLLOW_OPEN, openNoFollowSync, READ_NONBLOCK, readBoundedFile, type NoFollowPlatform } from '../../src/backend/util/bounded-file';

vi.mock('node:fs', { spy: true });

/** Cas de Windows : pas de drapeau « ne pas suivre de lien » à l'ouverture. */
const WINDOWS: NoFollowPlatform = { flag: 0 };
/** Drapeau réel de ce poste ; `undefined` sous Windows. */
const REAL_FLAG = fs.constants.O_NOFOLLOW as number | undefined;
/** Réglage par défaut attendu : le drapeau de la plate-forme, 0 là où il n'existe pas (rétabli après chaque essai). */
const DEFAULT_FLAG = REAL_FLAG ?? 0;
/** Message de l'ouverture avec `O_NOFOLLOW` sous Linux (table des erreurs de libuv). */
const ELOOP_TEXT = (path: string) => `ELOOP: too many symbolic links encountered, open '${path}'`;
const T0 = new Date('2026-10-01T08:00:00.000Z');
const T1 = new Date('2026-10-02T08:00:00.000Z');

/** Sonde : sous Windows, créer un lien symbolique demande un droit ; sans lui, EPERM. */
const linkRefusal = ((): string | null => {
  const dir = fs.mkdtempSync(join(tmpdir(), 'pos-lien-sonde-'));
  try {
    fs.writeFileSync(join(dir, 'cible'), '');
    fs.symlinkSync(join(dir, 'cible'), join(dir, 'lien'));
    return null;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EPERM' || code === 'EACCES') return code;
    throw e;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
})();
const canLink = linkRefusal === null;
const LIEN_IMPOSSIBLE = linkRefusal ? ` — ignoré : ce poste refuse de créer un lien symbolique (${linkRefusal})` : '';

let root = '';
let n = 0;
/** Fichier neuf de contenu `content`, daté de `at` si donné. */
function file(content: string, at?: Date): string {
  const path = join(root, `f${n++}`);
  fs.writeFileSync(path, content);
  if (at) fs.utimesSync(path, at, at);
  return path;
}
/** Remplace `path` par un lien vers `target`. */
function swapToLink(path: string, target: string): void {
  fs.rmSync(path);
  fs.symlinkSync(target, path);
}
/** Oublie les ouvertures et fermetures relevées jusqu'ici. */
function track(): void {
  vi.mocked(fs.openSync).mockClear();
  vi.mocked(fs.closeSync).mockClear();
  vi.mocked(fs.readSync).mockClear();
}
/** Descripteurs rendus par `openSync` et descripteurs fermés, depuis `track()`. */
const opened = () => vi.mocked(fs.openSync).mock.results.flatMap((r) => (r.type === 'return' ? [r.value as number] : []));
const closed = () => vi.mocked(fs.closeSync).mock.calls.map(([fd]) => fd);
function thrown(fn: () => unknown): NodeJS.ErrnoException {
  try {
    fn();
  } catch (e) {
    return e as NodeJS.ErrnoException;
  }
  throw new Error('L’ouverture devait être refusée.');
}
const shape = (e: NodeJS.ErrnoException) => ({ message: e.message, code: e.code, errno: e.errno, syscall: e.syscall, path: e.path });

beforeAll(() => {
  root = fs.mkdtempSync(join(tmpdir(), 'pos-d229-lien-'));
});
afterAll(() => {
  if (root) fs.rmSync(root, { recursive: true, force: true });
});
beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => {
  NO_FOLLOW_OPEN.flag = DEFAULT_FLAG;
  delete NO_FOLLOW_OPEN.beforeOpen;
});

describe('sans O_NOFOLLOW (Windows simulé par injection) : un fichier ordinaire est lu, rien d’autre ne change', () => {
  it('fichier ordinaire : ouvert et lu comme avec le drapeau ; fichier absent : même code ENOENT', () => {
    const path = file('exact');
    track();
    const fd = openNoFollowSync(path, READ_NONBLOCK, WINDOWS);
    try {
      expect(fs.readFileSync(fd, 'utf8')).toBe('exact');
    } finally {
      fs.closeSync(fd);
    }
    expect(opened()).toEqual([fd]);
    NO_FOLLOW_OPEN.flag = 0;
    expect(readBoundedFile(path, 5, 'Source', { noFollow: true, checkMtime: true }).toString()).toBe('exact');
    expect(thrown(() => openNoFollowSync(join(root, 'absent'), READ_NONBLOCK, WINDOWS)).code).toBe('ENOENT');
  });

  it('dossier : refusé, descripteurs fermés ; là où O_NOFOLLOW existe, le même refus mot pour mot qu’avec le drapeau', () => {
    const dir = join(root, 'dossier');
    fs.mkdirSync(dir);
    NO_FOLLOW_OPEN.flag = 0;
    track();
    const windows = thrown(() => readBoundedFile(dir, 5, 'Source', { noFollow: true }));
    expect(closed()).toEqual(opened());
    if (REAL_FLAG !== undefined) {
      NO_FOLLOW_OPEN.flag = REAL_FLAG;
      const linux = thrown(() => readBoundedFile(dir, 5, 'Source', { noFollow: true }));
      expect([windows.code, windows.message]).toEqual([linux.code, linux.message]);
      expect(windows).toMatchObject({ code: 'UNSUPPORTED', message: 'Source dépasse la limite autorisée ou n’est pas un fichier ordinaire.' });
    }
  });

  it('fichier sain réécrit entre le relevé et l’ouverture : lu au second relevé (pas de faux refus), le premier descripteur fermé', () => {
    const path = file('exact', T0);
    let calls = 0;
    NO_FOLLOW_OPEN.flag = 0;
    NO_FOLLOW_OPEN.beforeOpen = () => {
      if (++calls === 1) fs.writeFileSync(path, 'réécrit, plus long');
    };
    track();
    expect(readBoundedFile(path, 64, 'Source', { noFollow: true, checkMtime: true }).toString()).toBe('réécrit, plus long');
    expect(calls).toBe(2);
    expect(opened()).toHaveLength(2);
    expect(closed()).toEqual(opened());
  });

  it('écart aux deux relevés (fichier réécrit à chaque fois) : refus ELOOP, les deux descripteurs fermés', () => {
    const path = file('exact', T0);
    let calls = 0;
    track();
    const e = thrown(() => openNoFollowSync(path, READ_NONBLOCK, { flag: 0, beforeOpen: () => fs.writeFileSync(path, 'x'.repeat(++calls * 7)) }));
    expect(e).toMatchObject({ code: 'ELOOP', syscall: 'open', path, message: ELOOP_TEXT(path) });
    expect(calls).toBe(2);
    expect(opened()).toHaveLength(2);
    expect(closed()).toEqual(opened());
  });

  it('relevé du descripteur en échec : erreur du système telle quelle, descripteur fermé', () => {
    const path = file('exact');
    vi.mocked(fs.fstatSync).mockImplementationOnce((() => {
      throw Object.assign(new Error('EIO: i/o error, fstat'), { code: 'EIO' });
    }) as typeof fs.fstatSync);
    track();
    expect(thrown(() => openNoFollowSync(path, READ_NONBLOCK, WINDOWS)).code).toBe('EIO');
    expect(opened()).toHaveLength(1);
    expect(closed()).toEqual(opened());
  });
});

describe.skipIf(!canLink)(`sans O_NOFOLLOW (Windows simulé par injection) : un lien n’est jamais suivi${LIEN_IMPOSSIBLE}`, () => {
  it('lien posé à la place du fichier avant l’ouverture : refusé sans aucune ouverture, ELOOP mot pour mot comme avec le drapeau', () => {
    const target = file('exact');
    const link = join(root, 'lien');
    fs.symlinkSync(target, link);
    // Contrôle : sans `noFollow`, le lien est suivi et le fichier visé lu ; le refus qui suit vient donc du lien.
    expect(readBoundedFile(link, 5).toString()).toBe('exact');
    track();
    const e = thrown(() => openNoFollowSync(link, READ_NONBLOCK, WINDOWS));
    expect(e).toMatchObject({ code: 'ELOOP', syscall: 'open', path: link, message: ELOOP_TEXT(link) });
    expect(opened()).toEqual([]);
    NO_FOLLOW_OPEN.flag = 0;
    // Refus que `readOneCopy` (documents/service.ts) dit « La copie OneNote n’a pas pu être lue (ELOOP) ».
    expect(thrown(() => readBoundedFile(link, 5, 'La copie OneNote', { noFollow: true, checkMtime: true }))).toMatchObject({ code: 'ELOOP', message: ELOOP_TEXT(link) });
    expect(opened()).toEqual([]);
    if (REAL_FLAG !== undefined) expect(shape(e)).toEqual(shape(thrown(() => openNoFollowSync(link, READ_NONBLOCK, { flag: REAL_FLAG }))));
  });

  it('lien échangé entre le relevé et l’ouverture : écart vu sur le descripteur (taille, puis date), second relevé, ELOOP ; descripteur fermé, fichier visé jamais lu', () => {
    // Chaque moitié du recoupement seule : cible d'une autre taille et de même date, puis de même taille et d'une autre date.
    for (const target of [file('autre contenu', T0), file('autre', T1)]) {
      const path = file('exact', T0);
      let calls = 0;
      NO_FOLLOW_OPEN.flag = 0;
      NO_FOLLOW_OPEN.beforeOpen = () => {
        if (++calls === 1) swapToLink(path, target);
      };
      track();
      expect(thrown(() => readBoundedFile(path, 64, 'La copie OneNote', { noFollow: true, checkMtime: true }))).toMatchObject({ code: 'ELOOP', syscall: 'open', path, message: ELOOP_TEXT(path) });
      expect(calls).toBe(1);
      expect(opened()).toHaveLength(1);
      expect(closed()).toEqual(opened());
      expect(fs.readSync).not.toHaveBeenCalled();
    }
  });

  it('dossier au relevé, remplacé avant l’ouverture par un lien vers un fichier de même taille et de même date : le type est recoupé aussi, ELOOP, descripteur fermé', () => {
    const dir = join(root, `dossier-echange-${n++}`);
    fs.mkdirSync(dir);
    const target = file('d'.repeat(fs.lstatSync(dir).size), T0);
    fs.utimesSync(dir, T0, T0);
    // Précondition : seul le type distingue le relevé du dossier du fichier visé.
    expect([fs.lstatSync(dir).size, fs.lstatSync(dir).mtimeMs]).toEqual([fs.statSync(target).size, fs.statSync(target).mtimeMs]);
    NO_FOLLOW_OPEN.flag = 0;
    NO_FOLLOW_OPEN.beforeOpen = (p) => {
      if (!fs.lstatSync(p).isSymbolicLink()) {
        fs.rmSync(p, { recursive: true });
        fs.symlinkSync(target, p);
      }
    };
    track();
    expect(thrown(() => readBoundedFile(dir, 1 << 20, 'Source', { noFollow: true, checkMtime: true }))).toMatchObject({ code: 'ELOOP', message: ELOOP_TEXT(dir) });
    expect(opened()).toHaveLength(1);
    expect(closed()).toEqual(opened());
    expect(fs.readSync).not.toHaveBeenCalled();
  });

  it('fichier au relevé, remplacé avant l’ouverture par un lien vers un dossier : ELOOP (jamais le descripteur du dossier rendu à l’appelant), descripteur fermé', () => {
    // Revue de D229-LIEN-BORNE (R2) : sans cet essai, rendre le descripteur quand le type ouvert n'est pas ordinaire
    // (l'appelant refuserait alors en UNSUPPORTED) restait vert.
    const path = file('exact', T0);
    const dir = join(root, `dossier-vise-${n++}`);
    fs.mkdirSync(dir);
    NO_FOLLOW_OPEN.flag = 0;
    NO_FOLLOW_OPEN.beforeOpen = (p) => {
      if (!fs.lstatSync(p).isSymbolicLink()) {
        fs.rmSync(p);
        fs.symlinkSync(dir, p);
      }
    };
    track();
    expect(thrown(() => openNoFollowSync(path, READ_NONBLOCK))).toMatchObject({ code: 'ELOOP', message: ELOOP_TEXT(path) });
    expect(opened()).toHaveLength(1);
    expect(closed()).toEqual(opened());
  });

  it('limite connue, dite : échange, entre le relevé et l’ouverture, vers un jumeau de même taille et de même date — passe sans O_NOFOLLOW ; le drapeau, là où il existe, refuse ce même lien', () => {
    const path = file('exact', T0);
    const twin = file('autre', T0);
    NO_FOLLOW_OPEN.flag = 0;
    NO_FOLLOW_OPEN.beforeOpen = (p) => {
      if (!fs.lstatSync(p).isSymbolicLink()) swapToLink(p, twin);
    };
    // Limite : le relevé du descripteur ne distingue pas le jumeau du fichier relevé ; ses octets sont rendus.
    expect(readBoundedFile(path, 5, 'Source', { noFollow: true, checkMtime: true }).toString()).toBe('autre');
    expect([fs.lstatSync(path).isSymbolicLink(), fs.statSync(path).size, fs.statSync(path).mtimeMs]).toEqual([true, 5, T0.getTime()]);
    if (REAL_FLAG !== undefined) expect(thrown(() => openNoFollowSync(path, READ_NONBLOCK, { flag: REAL_FLAG })).code).toBe('ELOOP');
  });
});

describe.skipIf(REAL_FLAG === undefined)('là où O_NOFOLLOW existe (Linux, macOS) : comportement d’avant, à l’identique', () => {
  it('drapeau détecté ; une seule ouverture avec le drapeau, aucun relevé, crochet jamais appelé ; sans `noFollow`, ouverture sans drapeau', () => {
    expect(NO_FOLLOW_OPEN.flag).toBe(REAL_FLAG);
    const path = file('exact');
    const hook = vi.fn();
    NO_FOLLOW_OPEN.beforeOpen = hook;
    vi.mocked(fs.lstatSync).mockClear();
    track();
    expect(readBoundedFile(path, 5, 'Source', { noFollow: true, checkMtime: true }).toString()).toBe('exact');
    expect(readBoundedFile(path, 5, 'Source').toString()).toBe('exact');
    expect(vi.mocked(fs.openSync).mock.calls.map(([opened, flags]) => [opened, flags])).toEqual([[path, READ_NONBLOCK | REAL_FLAG!], [path, READ_NONBLOCK]]);
    expect(closed()).toEqual(opened());
    expect(fs.lstatSync).not.toHaveBeenCalled();
    expect(hook).not.toHaveBeenCalled();
  });
});

describe.skipIf(!canLink)(`Node tel qu’il est sous Windows (constants.O_NOFOLLOW absent) : détection par défaut${LIEN_IMPOSSIBLE}`, () => {
  let windows: typeof import('../../src/backend/util/bounded-file');
  beforeAll(async () => {
    vi.doMock('node:fs', async (importOriginal) => {
      const real = await importOriginal<typeof import('node:fs')>();
      const constants = { ...real.constants, O_NOFOLLOW: undefined };
      return { ...real, constants, default: { ...real, constants } };
    });
    vi.resetModules();
    windows = await import('../../src/backend/util/bounded-file');
  });
  afterAll(() => {
    vi.doUnmock('node:fs');
    vi.resetModules();
  });

  it('readBoundedFile(noFollow) d’un lien : ELOOP, jamais les octets du fichier visé ; drapeau par défaut 0', () => {
    const target = file('exact');
    const link = join(root, 'lien-windows');
    fs.symlinkSync(target, link);
    expect(thrown(() => windows.readBoundedFile(link, 5, 'La copie OneNote', { noFollow: true, checkMtime: true }))).toMatchObject({ code: 'ELOOP', message: ELOOP_TEXT(link) });
    expect(windows.NO_FOLLOW_OPEN.flag).toBe(0);
    expect(windows.readBoundedFile(target, 5, 'Source', { noFollow: true, checkMtime: true }).toString()).toBe('exact');
  });
});
