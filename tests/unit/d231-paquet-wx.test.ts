/**
 * D231-PAQUET-WX (constat m6 de la revue de D229-COPIES-SANS-LIEN, même règle que la décision D-226 point 8, option a) :
 * `anonymizedCopy` (`documents/package.ts`) écrit `out` en création exclusive dans toutes ses branches (rien à retirer,
 * métadonnées retirées, ODT à plat). Un lien posé à la place de `out` (avec ou sans cible) n'est jamais suivi : refus
 * `CONFLICT`, le fichier visé reste intact, rien n'est créé à la cible d'un lien pendant.
 *
 * La course est rendue déterministe de deux façons : par l'appel direct de l'adaptateur avec un `out` déjà remplacé par un
 * lien (la fonction ne retire jamais `out` elle-même : ses appelants le font, ou le créent dans un dossier neuf), et par
 * un `write` espion (ou un crochet sur la lecture de la source) qui pose le lien pendant l'exécution.
 *
 * Relance 1 (revue adverse) : la branche « métadonnées retirées » produit son résultat dans un dossier privé neuf du
 * système (nom court), jamais à côté de `out` : un nom de `out` long et non latin (ENAMETOOLONG avec le temporaire
 * voisin de la première version) est copié ; le résultat est relu sans suivre de lien ; le dossier est retiré dans tous
 * les cas ; les erreurs autres qu'EEXIST ne deviennent pas CONFLICT. Le RTF (`rtf.ts`) reste hors de cette tranche
 * (écriture par `writeFileAtomic`, renommage : un lien n'y est pas suivi, mais ce n'est pas une création exclusive).
 *
 * Relance 2 : relevé `lstat(out)` avant l'ouverture et recoupement après (appareil, numéro) pour Windows, où `'wx'`
 * (`CREATE_NEW` sans `FILE_FLAG_OPEN_REPARSE_POINT`) suivrait probablement un lien sans cible : simulé par le double de
 * `node:fs` (`windowsWx`), jamais par une variable d'environnement ; lien posé à l'instant de l'ouverture (espion sur
 * `openSync`) ; échec de l'écriture finale du seul descripteur de `out` ; dossier de `out` créé s'il manque ;
 * retrait impossible du dossier privé (trace) ; dossier temporaire du système inutilisable ; codes d'erreur portables.
 * Non éprouvé sous Windows : `CREATE_NEW`, `lstat`/`fstat` (numéro d'un même fichier), `ENOENT` au lieu d'`ENOTDIR`,
 * retrait sous antivirus ; seule la simulation de `'wx'` qui suit un lien est jouée, sous Linux. Les essais à lien
 * exigent le droit d'en créer. À inscrire dans la prochaine demande de recette Windows (hors de cette tranche).
 *
 * Relance 3 : contrôle de place de `out` après l'ouverture (`ANON_PLACE`, objet de réglages exporté, jamais une variable
 * d'environnement) pour une jonction vers un chemin de volume que `lstat` de Node suit sous Windows (le relevé et le
 * recoupement la passent) : appareil du descripteur égal à celui du dossier, chemin réel de `out` égal à celui du dossier
 * suivi du nom (`samePlace`) ; joué sous Linux par le double (`lstatFollows`, `folderDev`, `windowsWx`) et par `ANON_PLACE` ;
 * essai Windows réel (`mountvol`, `mklink /J`), sauté ailleurs, non éprouvé sous Windows. Identités comparées en `bigint`
 * (`inoSkew`). Le double intercepte toute ouverture de `out`, quel que soit le drapeau ; le descripteur est vérifié fermé
 * (`outFd === -1`) après chaque appel. Trace du retrait impossible sans « faite » ; dossier du système plein à l'écriture
 * du résultat intermédiaire nommé ; dossier de `out` impossible à créer (« rien à retirer ») : erreur système brute.
 *
 * Relance 4 : le contrôle « même appareil que le dossier » n'a lieu que sous Windows (`ANON_PLACE.platform`, sinon la plate-forme
 * du processus) : sous overlayfs (Linux), un fichier rend l'appareil de sa couche et son dossier celui de l'overlay, d'où un
 * faux refus de toute copie saine (essai réel dans un espace de noms de montage privé, sauté avec son motif sans droit de
 * montage) ; le contrôle du chemin réel reste sur toutes les plates-formes. Essais ajoutés : écart d'appareil au recoupement
 * (`outDevSkew`), dossier de `out` qui est un vrai lien vers un dossier, dossier de `out` illisible (`folderUnreadable`), refus
 * de place au texte neutre mot pour mot, essai Windows réel qui vérifie sa prémisse et l'origine du refus.
 */
import { spawnSync } from 'node:child_process';
import { chmodSync, constants, mkdirSync, mkdtempSync, readdirSync, realpathSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { fodtAdapter, odtAdapter } from '../../src/backend/modules/documents/odt';
import { ANON_PLACE, anonymizedCopy, writeEntries } from '../../src/backend/modules/documents/package';
import { removeTreeSync } from '../../src/backend/util/files';
import { IDENTIFYING_PROPS, writeDocx } from '../fixtures/documents/docx-builder';
import { writeFlat } from '../fixtures/formats/flat-builder';
import { identifyingMeta, writeOdt, zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { existsSync, lstatSync, readFileSync, statSync } from '../../src/backend/util/fs';

/**
 * Crochets d'essai du double de `node:fs` (course et plate-forme rendues déterministes, jamais par une variable
 * d'environnement lue par le produit) :
 * - `afterRead` : appelé après chaque `readFileSync` du module ;
 * - `outPath` : le `out` surveillé. TOUTE ouverture de `out`, quel que soit le drapeau (relance 3), appelle `beforeOpen`
 *   juste AVANT l'ouverture réelle (le lien est posé à l'instant de l'ouverture) et `afterOpen` juste APRÈS (échange du
 *   fichier ouvert) ; `outFd` est le descripteur relevé, remis à -1 à sa fermeture ;
 * - `windowsWx` : simulation « Windows » d'une ouverture EXCLUSIVE (`'wx'`, `'wx+'`, `'ax'`, `'ax+'` ou bit `O_EXCL` : CREATE_NEW
 *   sans FILE_FLAG_OPEN_REPARSE_POINT, libuv `fs__open`) : un lien est suivi à sa cible, que l'ouverture crée si elle est
 *   absente ; non éprouvé sous Windows, c'est l'hypothèse de la revue ;
 * - `lstatFollows` : `lstatSync(out)` suit le lien (jonction vers un chemin de volume, que `lstat` de Node suit sous
 *   Windows : repli sur `stat`) ;
 * - `folderDev` : `statSync` de ce dossier rend un appareil différent (le dossier est sur un autre volume que le fichier ouvert) ;
 * - `folderUnreadable` : `statSync` de ce dossier échoue (EACCES : appareil du dossier illisible) ;
 * - `outDevSkew` : `lstatSync(out, { bigint: true })` (le recoupement) rend un appareil différent de 1 de celui du descripteur ;
 * - `inoSkew` : `fstatSync(fd, { bigint: true })` de `out` rend un numéro différent de 1, au-delà de 2^53 (arrondi à
 *   l'identique en nombre JS) ; sans `bigint`, rien n'est changé ;
 * - `failAnonWrite` : toute ouverture d'un fichier sous un dossier `project-os-anon-*` est refusée (ENOSPC : dossier du système plein) ;
 * - `failOutWrite` : l'écriture par le descripteur de `out` lui-même est refusée (disque plein) ;
 * - `rmdirBusy` : `rmdirSync` d'un dossier `project-os-anon-*` est refusé (EBUSY, antivirus).
 */
const hook = vi.hoisted(() => ({
  afterRead: null as null | ((path: string) => void),
  outPath: '',
  beforeOpen: null as null | (() => void),
  afterOpen: null as null | (() => void),
  windowsWx: false,
  lstatFollows: false,
  folderDev: '',
  folderUnreadable: '',
  outDevSkew: false,
  inoSkew: false,
  failAnonWrite: false,
  failOutWrite: false,
  outFd: -1,
  rmdirBusy: false,
}));
vi.mock('node:fs', async (original) => {
  const actual = await original<typeof import('node:fs')>();
  return {
    ...actual,
    readFileSync: ((...args: Parameters<typeof actual.readFileSync>) => {
      const result = actual.readFileSync(...args);
      if (hook.afterRead) hook.afterRead(String(args[0]));
      return result;
    }) as typeof actual.readFileSync,
    openSync: ((...args: Parameters<typeof actual.openSync>) => {
      const path = String(args[0]);
      if (hook.failAnonWrite && path.includes('project-os-anon-')) throw Object.assign(new Error(`ENOSPC: no space left on device, open '${path}'`), { code: 'ENOSPC' });
      if (path !== hook.outPath) return actual.openSync(...args);
      if (hook.beforeOpen) hook.beforeOpen();
      const flags = args[1];
      const exclusive = (typeof flags === 'string' && ['wx', 'wx+', 'ax', 'ax+'].includes(flags)) || (typeof flags === 'number' && (flags & constants.O_EXCL) !== 0);
      let target = path;
      if (hook.windowsWx && exclusive && actual.lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()) target = actual.readlinkSync(path);
      const fd = actual.openSync(target, args[1], args[2]);
      hook.outFd = fd;
      if (hook.afterOpen) hook.afterOpen();
      return fd;
    }) as typeof actual.openSync,
    lstatSync: ((...args: Parameters<typeof actual.lstatSync>) => {
      if (hook.lstatFollows && String(args[0]) === hook.outPath) return (actual.statSync as (...a: unknown[]) => unknown)(...args);
      const result = (actual.lstatSync as (...a: unknown[]) => unknown)(...args) as { dev: bigint } | undefined;
      const options = args[1] as { bigint?: boolean } | undefined;
      if (hook.outDevSkew && String(args[0]) === hook.outPath && options?.bigint === true && result) return Object.assign(Object.create(Object.getPrototypeOf(result)), result, { dev: result.dev + 1n });
      return result;
    }) as typeof actual.lstatSync,
    statSync: ((...args: Parameters<typeof actual.statSync>) => {
      if (hook.folderUnreadable !== '' && String(args[0]) === hook.folderUnreadable) throw Object.assign(new Error(`EACCES: permission denied, stat '${String(args[0])}'`), { code: 'EACCES' });
      const result = (actual.statSync as (...a: unknown[]) => unknown)(...args) as { dev: bigint | number } | undefined;
      if (hook.folderDev !== '' && String(args[0]) === hook.folderDev && result) return Object.assign(Object.create(Object.getPrototypeOf(result)), result, { dev: typeof result.dev === 'bigint' ? result.dev + 1n : result.dev + 1 });
      return result;
    }) as typeof actual.statSync,
    fstatSync: ((...args: Parameters<typeof actual.fstatSync>) => {
      const result = (actual.fstatSync as (...a: unknown[]) => unknown)(...args) as { ino: bigint | number };
      const options = args[1] as { bigint?: boolean } | undefined;
      if (hook.inoSkew && args[0] === hook.outFd && options?.bigint === true) return Object.assign(Object.create(Object.getPrototypeOf(result)), result, { ino: (result.ino as bigint) + 1n });
      return result;
    }) as typeof actual.fstatSync,
    // Le numéro du descripteur de `out` est oublié à sa fermeture : un autre fichier ouvert ensuite peut le reprendre.
    closeSync: ((fd: number) => {
      if (fd === hook.outFd) hook.outFd = -1;
      return actual.closeSync(fd);
    }) as typeof actual.closeSync,
    // Écriture par descripteur refusée (disque plein) : la copie déjà créée en création exclusive ne doit pas rester.
    writeFileSync: ((...args: Parameters<typeof actual.writeFileSync>) => {
      if (hook.failOutWrite && typeof args[0] === 'number' && args[0] === hook.outFd) throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' });
      return actual.writeFileSync(...args);
    }) as typeof actual.writeFileSync,
    rmdirSync: ((...args: Parameters<typeof actual.rmdirSync>) => {
      if (hook.rmdirBusy && String(args[0]).includes('project-os-anon-')) throw Object.assign(new Error(`EBUSY: resource busy or locked, rmdir '${String(args[0])}'`), { code: 'EBUSY' });
      return actual.rmdirSync(...args);
    }) as typeof actual.rmdirSync,
  };
});

const root = mkdtempSync(join(tmpdir(), 'd231-paquet-wx-'));
afterAll(() => removeTreeSync(root));
afterEach(() => {
  hook.afterRead = null;
  hook.outPath = '';
  hook.beforeOpen = null;
  hook.afterOpen = null;
  hook.windowsWx = false;
  hook.lstatFollows = false;
  hook.folderDev = '';
  hook.folderUnreadable = '';
  hook.outDevSkew = false;
  hook.inoSkew = false;
  hook.failAnonWrite = false;
  hook.failOutWrite = false;
  hook.outFd = -1;
  hook.rmdirBusy = false;
  ANON_PLACE.realpath = REAL_PLACE.realpath;
  delete ANON_PLACE.platform;
});

/** Sonde : sous Windows, créer un lien symbolique de fichier demande un droit ; sans lui, EPERM. */
const linkRefusal = ((): string | null => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-lien-sonde-'));
  try {
    writeFileSync(join(dir, 'cible'), '');
    symlinkSync(join(dir, 'cible'), join(dir, 'lien'));
    return null;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EPERM' || code === 'EACCES') return code;
    throw e;
  } finally {
    removeTreeSync(dir);
  }
})();
const REAL_PLACE = { realpath: ANON_PLACE.realpath };
const IGNORE = linkRefusal ? ` — ignoré : ce poste refuse de créer un lien symbolique (${linkRefusal})` : '';

let n = 0;
const fresh = (): string => {
  const d = join(root, `c${++n}`);
  mkdirSync(d);
  return d;
};

const CASES = [
  ['docx, rien à retirer', (d: string) => ({ adapter: docxAdapter, ext: 'docx', source: writeDocx(join(d, 's.docx')), out: join(d, 'copie.docx'), removed: false })],
  ['docx, métadonnées retirées', (d: string) => ({ adapter: docxAdapter, ext: 'docx', source: writeDocx(join(d, 's.docx'), undefined, undefined, IDENTIFYING_PROPS), out: join(d, 'copie.docx'), removed: true })],
  ['fodt, métadonnées retirées', (d: string) => ({ adapter: fodtAdapter, ext: 'fodt', source: writeFlat(join(d, 's.fodt'), { meta: identifyingMeta() }), out: join(d, 'copie.fodt'), removed: true })],
  ['odt, métadonnées retirées', (d: string) => ({ adapter: odtAdapter, ext: 'odt', source: writeOdt(join(d, 's.odt'), { meta: identifyingMeta() }), out: join(d, 'copie.odt'), removed: true })],
  ['odt, rien à retirer', (d: string) => ({ adapter: odtAdapter, ext: 'odt', source: writeOdt(join(d, 's.odt')), out: join(d, 'copie.odt'), removed: false })],
] as const;

/** Texte du refus de place (relance 4, neutre : ni « a changé », ni « ni suivi »), mot pour mot. */
const NEUTRAL = 'L’emplacement de la copie n’est pas celui attendu (lien, jonction ou autre volume) : la copie n’a pas été faite. Un fichier vide a pu être créé à la cible.';
const refusal = (run: () => unknown): { code: unknown; message: string; details: unknown } => {
  try {
    run();
  } catch (e) {
    const p = e as { code?: unknown; message?: string; details?: unknown };
    return { code: p.code, message: String(p.message), details: p.details };
  }
  return { code: 'aucune erreur', message: '', details: undefined };
};

const leftovers = (d: string): string[] => readdirSync(d).filter((f) => f.includes('.anon') || f.includes('tmp'));

describe('anonymizedCopy : out en création exclusive', () => {
  it.each(CASES)('cas sain, %s : copie créée, résultat inchangé, aucun fichier voisin laissé', (_nom, make) => {
    const d = fresh();
    const c = make(d);
    hook.outPath = c.out;
    const removed = c.adapter.anonymizedCopy(c.source, c.out);
    expect(hook.outFd).toBe(-1); // descripteur de out fermé après la copie (une fuite tiendrait le fichier ouvert sous Windows)
    expect(removed.length > 0).toBe(c.removed);
    expect(statSync(c.out).isFile()).toBe(true);
    expect(readFileSync(c.out).equals(readFileSync(c.source))).toBe(!c.removed);
    // Contenu visible inchangé, métadonnées identifiantes retirées (et non seulement une copie différente de la source).
    expect(c.adapter.inspect(c.out).identifying).toEqual([]);
    const text = c.adapter.read(c.source).text;
    expect(text.length).toBeGreaterThan(0);
    expect(c.adapter.read(c.out).text).toBe(text);
    if (c.removed) expect(c.adapter.inspect(c.source).identifying.length).toBeGreaterThan(0);
    expect(readdirSync(d).sort()).toEqual([`copie.${c.ext}`, `s.${c.ext}`]);
    // Rejouer sur une copie déjà présente : refus, octets de la copie conservés.
    const before = readFileSync(c.out);
    expect(() => c.adapter.anonymizedCopy(c.source, c.out)).toThrowError(expect.objectContaining({ code: 'CONFLICT' }));
    expect(hook.outFd).toBe(-1);
    expect(readFileSync(c.out).equals(before)).toBe(true);
  });

  it.skipIf(linkRefusal !== null).each(CASES)(`lien vers un fichier hors de l’espace à la place de out, %s : refus, fichier visé intact${IGNORE}`, (_nom, make) => {
    const d = fresh();
    const c = make(d);
    const victim = join(d, 'victime.txt');
    writeFileSync(victim, 'ne pas toucher');
    chmodSync(victim, 0o640);
    const before = statSync(victim);
    symlinkSync(victim, c.out);
    expect(() => c.adapter.anonymizedCopy(c.source, c.out)).toThrowError(expect.objectContaining({ code: 'CONFLICT' }));
    expect(readFileSync(victim, 'utf8')).toBe('ne pas toucher');
    expect(statSync(victim).mode).toBe(before.mode);
    expect(lstatSync(c.out).isSymbolicLink()).toBe(true);
    expect(leftovers(d)).toEqual([]);
  });

  it.skipIf(linkRefusal !== null).each(CASES)(`lien sans cible à la place de out, %s : refus, rien créé à la cible${IGNORE}`, (_nom, make) => {
    const d = fresh();
    const c = make(d);
    const target = join(d, 'absente.bin');
    symlinkSync(target, c.out);
    expect(() => c.adapter.anonymizedCopy(c.source, c.out)).toThrowError(expect.objectContaining({ code: 'CONFLICT' }));
    expect(existsSync(target)).toBe(false);
    expect(lstatSync(c.out).isSymbolicLink()).toBe(true);
    expect(leftovers(d)).toEqual([]);
  });

  it('fichier ordinaire déjà présent à la place de out : refus, octets conservés', () => {
    const d = fresh();
    const c = CASES[3][1](d);
    writeFileSync(c.out, 'déjà là');
    expect(() => c.adapter.anonymizedCopy(c.source, c.out)).toThrowError(expect.objectContaining({ code: 'CONFLICT' }));
    expect(readFileSync(c.out, 'utf8')).toBe('déjà là');
    expect(leftovers(d)).toEqual([]);
  });

  it('métadonnées illisibles : refus sans copie (inchangé)', () => {
    const d = fresh();
    const out = join(d, 'copie.odt');
    const source = writeOdt(join(d, 's.odt'), { meta: '<office:document-meta' });
    expect(() => odtAdapter.anonymizedCopy(source, out)).toThrow(/Retrait des métadonnées identifiantes impossible/);
    expect(existsSync(out)).toBe(false);
  });
});

describe('anonymizedCopy : résultat intermédiaire dans un dossier privé du système (relance 1)', () => {
  /** Dossier du système d'essai : `os.tmpdir()` y est redirigé, pour constater que rien n'y est laissé. */
  let system = '';
  const saved: Record<string, string | undefined> = {};
  const VARS = ['TMPDIR', 'TEMP', 'TMP'];
  beforeEach(() => {
    system = fresh();
    for (const v of VARS) {
      saved[v] = process.env[v];
      process.env[v] = system;
    }
  });
  afterEach(() => {
    for (const v of VARS) {
      if (saved[v] === undefined) delete process.env[v];
      else process.env[v] = saved[v];
    }
  });

  const odtEntries = (source: string) => zipEntries(source).map(({ name, data }) => ({ name, data }));

  it('nom de out long et non latin (196 octets), métadonnées retirées : copie faite (le temporaire voisin le refusait en ENAMETOOLONG)', () => {
    const d = fresh();
    const source = writeOdt(join(d, 's.odt'), { meta: identifyingMeta() });
    const name = `${'я'.repeat(96)}.odt`;
    expect(Buffer.byteLength(name)).toBe(196);
    const removed = odtAdapter.anonymizedCopy(source, join(d, name));
    expect(removed.length).toBeGreaterThan(0);
    expect(odtAdapter.inspect(join(d, name)).identifying).toEqual([]);
    expect(readdirSync(d).sort()).toEqual([name, 's.odt'].sort());
    expect(readdirSync(system)).toEqual([]);
  });

  it('nom de out de 204 octets, métadonnées retirées : copie faite, aucun fichier voisin laissé', () => {
    const d = fresh();
    const source = writeOdt(join(d, 's.odt'), { meta: identifyingMeta() });
    const name = `${'я'.repeat(100)}.odt`;
    odtAdapter.anonymizedCopy(source, join(d, name));
    expect(readdirSync(d).sort()).toEqual([name, 's.odt'].sort());
    expect(readdirSync(system)).toEqual([]);
  });

  it('dossier privé retiré dans tous les cas : succès, copie déjà présente, écriture du résultat refusée', () => {
    const d = fresh();
    const source = writeOdt(join(d, 's.odt'), { meta: identifyingMeta() });
    odtAdapter.anonymizedCopy(source, join(d, 'a.odt'));
    expect(readdirSync(system)).toEqual([]);
    expect(() => odtAdapter.anonymizedCopy(source, join(d, 'a.odt'))).toThrowError(expect.objectContaining({ code: 'CONFLICT' }));
    expect(readdirSync(system)).toEqual([]);
    const boom = new Error('écriture impossible');
    expect(() =>
      anonymizedCopy(source, join(d, 'b.odt'), odtEntries(source), () => {
        throw boom;
      }),
    ).toThrow(boom);
    expect(readdirSync(system)).toEqual([]);
    expect(existsSync(join(d, 'b.odt'))).toBe(false);
  });

  it('le résultat intermédiaire n’est jamais écrit à côté de out', () => {
    const d = fresh();
    const source = writeOdt(join(d, 's.odt'), { meta: identifyingMeta() });
    const seen: string[] = [];
    anonymizedCopy(source, join(d, 'copie.odt'), odtEntries(source), (target, entries) => {
      seen.push(target);
      writeEntries(target, entries);
    });
    expect(seen).toHaveLength(1);
    expect(seen[0]!.startsWith(system)).toBe(true);
    expect(seen[0]!.startsWith(d)).toBe(false);
  });

  it.skipIf(linkRefusal !== null)(`résultat intermédiaire remplacé par un lien avant sa relecture : refus, fichier visé jamais lu, out absent${IGNORE}`, () => {
    const d = fresh();
    const source = writeOdt(join(d, 's.odt'), { meta: identifyingMeta() });
    const victim = join(d, 'secret.txt');
    writeFileSync(victim, 'SECRET DU POSTE');
    const out = join(d, 'copie.odt');
    expect(() =>
      anonymizedCopy(source, out, odtEntries(source), (target, entries) => {
        writeEntries(target, entries);
        unlinkSync(target);
        symlinkSync(victim, target);
      }),
    ).toThrowError(expect.objectContaining({ code: 'CONFLICT' }));
    expect(existsSync(out)).toBe(false);
    expect(readFileSync(victim, 'utf8')).toBe('SECRET DU POSTE');
    expect(readdirSync(system)).toEqual([]);
  });

  it.skipIf(linkRefusal !== null)(`lien posé à la place de out pendant l’écriture du résultat (« métadonnées retirées ») : refus par la seule création exclusive${IGNORE}`, () => {
    const d = fresh();
    const source = writeOdt(join(d, 's.odt'), { meta: identifyingMeta() });
    const victim = join(d, 'victime.txt');
    writeFileSync(victim, 'ne pas toucher');
    const out = join(d, 'copie.odt');
    expect(() =>
      anonymizedCopy(source, out, odtEntries(source), (target, entries) => {
        writeEntries(target, entries);
        symlinkSync(victim, out);
      }),
    ).toThrowError(expect.objectContaining({ code: 'CONFLICT' }));
    expect(readFileSync(victim, 'utf8')).toBe('ne pas toucher');
    expect(lstatSync(out).isSymbolicLink()).toBe(true);
  });

  it.skipIf(linkRefusal !== null)(`lien posé à la place de out après la lecture de la source (« rien à retirer ») : refus par la seule création exclusive${IGNORE}`, () => {
    const d = fresh();
    const source = writeOdt(join(d, 's.odt'));
    const victim = join(d, 'victime.txt');
    writeFileSync(victim, 'ne pas toucher');
    const out = join(d, 'copie.odt');
    hook.afterRead = (path) => {
      if (path === source) symlinkSync(victim, out);
    };
    expect(() => odtAdapter.anonymizedCopy(source, out)).toThrowError(expect.objectContaining({ code: 'CONFLICT' }));
    expect(readFileSync(victim, 'utf8')).toBe('ne pas toucher');
    expect(lstatSync(out).isSymbolicLink()).toBe(true);
  });

  it('écriture de la copie refusée après sa création (disque plein) : aucune copie partielle laissée, erreur d’origine (« rien à retirer ») ou INTERNAL (« métadonnées retirées »)', () => {
    const d = fresh();
    const clean = writeOdt(join(d, 's.odt'));
    const dirty = writeOdt(join(d, 'm.odt'), { meta: identifyingMeta() });
    // Seul le descripteur de `out` échoue : le résultat intermédiaire de la branche « métadonnées retirées » est bien écrit,
    // donc l'échec vient de l'écriture finale (relance 2 : chemin jusqu'ici jamais exercé).
    hook.failOutWrite = true;
    hook.outPath = join(d, 'a.odt');
    expect(() => odtAdapter.anonymizedCopy(clean, hook.outPath)).toThrowError(expect.objectContaining({ code: 'ENOSPC' }));
    expect(hook.outFd).toBe(-1);
    hook.outPath = join(d, 'b.odt');
    expect(() => odtAdapter.anonymizedCopy(dirty, hook.outPath)).toThrowError(expect.objectContaining({ code: 'INTERNAL', message: 'Le fichier n’a pas pu être écrit à cet emplacement.' }));
    expect(hook.outFd).toBe(-1);
    expect(existsSync(join(d, 'a.odt'))).toBe(false);
    expect(existsSync(join(d, 'b.odt'))).toBe(false);
    expect(readdirSync(system)).toEqual([]);
    expect(readdirSync(d).sort()).toEqual(['m.odt', 's.odt']);
  });

  const code = (run: () => unknown): string => {
    try {
      run();
    } catch (e) {
      return String((e as { code?: unknown }).code);
    }
    return 'aucune erreur';
  };

  it('dossier de out absent : créé dans les deux branches (« métadonnées retirées » : comme writeFileAtomic ; « rien à retirer » : il donnait ENOENT, demande d’ORCH) ; out sous un fichier : erreur système brute (« rien à retirer », code portable) ou INTERNAL (« métadonnées retirées »), jamais CONFLICT', () => {
    const d = fresh();
    const clean = writeOdt(join(d, 's.odt'));
    const dirty = writeOdt(join(d, 'm.odt'), { meta: identifyingMeta() });
    writeFileSync(join(d, 'fichier'), 'x');
    odtAdapter.anonymizedCopy(clean, join(d, 'absent', 'a', 'copie.odt'));
    expect(readFileSync(join(d, 'absent', 'a', 'copie.odt')).equals(readFileSync(clean))).toBe(true);
    odtAdapter.anonymizedCopy(dirty, join(d, 'absent', 'b', 'copie.odt'));
    expect(odtAdapter.inspect(join(d, 'absent', 'b', 'copie.odt')).identifying).toEqual([]);
    // Rien à retirer : erreur système brute. Linux : ENOTDIR ; Windows : libuv traduit ERROR_PATH_NOT_FOUND en ENOENT
    // (jamais ENOTDIR) : non éprouvé sous Windows. Ce qui compte : ce n'est ni un CONFLICT ni une réussite.
    const raw = code(() => odtAdapter.anonymizedCopy(clean, join(d, 'fichier', 'copie.odt')));
    expect(['ENOTDIR', 'ENOENT']).toContain(raw);
    expect(raw).not.toBe('CONFLICT');
    // Rien à retirer, dossier de out impossible à créer (un fichier au milieu du chemin) : l'erreur système brute, ni
    // INTERNAL ni CONFLICT (le texte générique est réservé à « métadonnées retirées »).
    const deep = code(() => odtAdapter.anonymizedCopy(clean, join(d, 'fichier', 'sous', 'copie.odt')));
    expect(deep).toMatch(/^E[A-Z]+$/);
    expect(deep).not.toBe('INTERNAL');
    expect(deep).not.toBe('CONFLICT');
    // Métadonnées retirées : INTERNAL qui dit que l'écriture a échoué.
    for (const out of [join(d, 'fichier', 'copie.odt'), join(d, 'fichier', 'sous', 'copie.odt')]) {
      expect(code(() => odtAdapter.anonymizedCopy(dirty, out))).toBe('INTERNAL');
      expect(() => odtAdapter.anonymizedCopy(dirty, out)).toThrow('Le fichier n’a pas pu être écrit à cet emplacement.');
    }
    expect(readdirSync(system)).toEqual([]);
  });

  it.skipIf(linkRefusal !== null).each(CASES)(`lien posé à l’instant même de l’ouverture de out, %s : refus par la seule création exclusive, victime intacte (un contrôle préalable suivi d’une ouverture non exclusive la tronquerait)${IGNORE}`, (_nom, make) => {
    const d = fresh();
    const c = make(d);
    const victim = join(d, 'victime.txt');
    writeFileSync(victim, 'ne pas toucher');
    hook.outPath = c.out;
    hook.beforeOpen = () => symlinkSync(victim, c.out);
    expect(() => c.adapter.anonymizedCopy(c.source, c.out)).toThrowError(expect.objectContaining({ code: 'CONFLICT' }));
    expect(hook.outFd).toBe(-1);
    expect(readFileSync(victim, 'utf8')).toBe('ne pas toucher');
    expect(lstatSync(c.out).isSymbolicLink()).toBe(true);
    expect(readdirSync(system)).toEqual([]);
  });

  describe('plate-forme simulée « Windows » : `\'wx\'` qui suit un lien (hypothèse de la revue, non éprouvée sous Windows)', () => {
    it.skipIf(linkRefusal !== null).each(CASES)(`lien sans cible posé avant l’appel, %s : refus par le relevé préalable, rien créé à la cible${IGNORE}`, (_nom, make) => {
      const d = fresh();
      const c = make(d);
      const target = join(d, 'absente.bin');
      symlinkSync(target, c.out);
      hook.outPath = c.out;
      hook.windowsWx = true;
      expect(() => c.adapter.anonymizedCopy(c.source, c.out)).toThrowError(expect.objectContaining({ code: 'CONFLICT' }));
      expect(existsSync(target)).toBe(false);
      expect(lstatSync(c.out).isSymbolicLink()).toBe(true);
    });

    it.skipIf(linkRefusal !== null).each(CASES)(`lien sans cible posé entre le relevé et l’ouverture, %s : recoupement après ouverture, refus, aucun octet écrit à la cible${IGNORE}`, (_nom, make) => {
      const d = fresh();
      const c = make(d);
      const target = join(d, 'absente.bin');
      hook.outPath = c.out;
      hook.windowsWx = true;
      hook.beforeOpen = () => symlinkSync(target, c.out);
      expect(() => c.adapter.anonymizedCopy(c.source, c.out)).toThrowError(expect.objectContaining({ code: 'CONFLICT' }));
      expect(hook.outFd).toBe(-1); // descripteur fermé au refus du recoupement
      // Limite dite : l'ouverture simulée a pu créer un fichier VIDE à la cible ; la copie n'y a jamais été écrite.
      expect(existsSync(target) ? statSync(target).size : 0).toBe(0);
      expect(lstatSync(c.out).isSymbolicLink()).toBe(true);
      expect(readdirSync(system)).toEqual([]);
    });

    it('fichier ordinaire échangé contre `out` juste après l’ouverture : recoupement par appareil et numéro, refus, l’autre fichier conservé', () => {
      const d = fresh();
      const source = writeOdt(join(d, 's.odt'));
      const out = join(d, 'copie.odt');
      hook.outPath = out;
      hook.afterOpen = () => {
        // Le descripteur ouvert garde l'ancien fichier (numéro encore occupé) : le nouveau a un autre numéro.
        unlinkSync(out);
        writeFileSync(out, 'autre fichier');
      };
      expect(() => odtAdapter.anonymizedCopy(source, out)).toThrowError(expect.objectContaining({ code: 'CONFLICT' }));
      expect(hook.outFd).toBe(-1);
      expect(readFileSync(out, 'utf8')).toBe('autre fichier');
    });

    it('identité comparée en bigint : un numéro de fichier qui ne diffère que de 1 au-delà de 2^53 est vu (en nombre JS, les deux seraient égaux)', () => {
      expect(Number(2n ** 60n)).toBe(Number(2n ** 60n + 1n));
      const d = fresh();
      const source = writeOdt(join(d, 's.odt'));
      const out = join(d, 'copie.odt');
      hook.outPath = out;
      hook.inoSkew = true;
      expect(refusal(() => odtAdapter.anonymizedCopy(source, out))).toMatchObject({ code: 'CONFLICT', message: NEUTRAL });
      expect(hook.outFd).toBe(-1);
    });
  });

  describe('contrôle de place de out après l’ouverture (relance 3) : jonction vers un chemin de volume que lstat de Node suit', () => {
    it.skipIf(linkRefusal !== null).each(CASES)(`jonction sans cible à la place de out (lstat qui la suit : relevé et recoupement passent), %s : chemin réel écarté, CONFLICT, descripteur fermé, aucun octet à la cible${IGNORE}`, (_nom, make) => {
      const d = fresh();
      const c = make(d);
      const target = join(d, 'ailleurs.bin');
      symlinkSync(target, c.out);
      hook.outPath = c.out;
      hook.windowsWx = true;
      hook.lstatFollows = true;
      const r = refusal(() => c.adapter.anonymizedCopy(c.source, c.out));
      expect(r.code).toBe('CONFLICT');
      // Le refus après ouverture ne prétend pas que rien n'a été suivi (limite : un fichier vide peut rester à la cible) et ne
      // dit pas que l'emplacement « a changé » (la jonction était là avant l'appel) : texte neutre, chemin dans details.
      expect(r.message).toBe(NEUTRAL);
      expect(r.details).toEqual({ target: c.out, emptyFileMayRemain: true });
      expect(hook.outFd).toBe(-1);
      // Limite dite : l'ouverture simulée a pu créer un fichier VIDE à la cible, jamais retiré ; aucun octet de la copie.
      expect(existsSync(target) ? statSync(target).size : 0).toBe(0);
      hook.lstatFollows = false;
      expect(lstatSync(c.out).isSymbolicLink()).toBe(true);
      expect(readdirSync(system)).toEqual([]);
    });

    it('chemin réel de out écarté par ANON_PLACE (volume sans lettre, autre chemin que son dossier suivi du nom) : refus ; appareil identique', () => {
      const d = fresh();
      const source = writeOdt(join(d, 's.odt'));
      const out = join(d, 'copie.odt');
      hook.outPath = out;
      ANON_PLACE.realpath = (path) => (path === out ? '/Volumes/autre/copie.odt' : realpathSync.native(path));
      const r = refusal(() => odtAdapter.anonymizedCopy(source, out));
      expect(r.code).toBe('CONFLICT');
      expect(r.message).toBe(NEUTRAL);
      expect(r.details).toEqual({ target: out, emptyFileMayRemain: true });
      expect(hook.outFd).toBe(-1);
      // Limite dite : le fichier créé (vide) n'est jamais retiré.
      expect(statSync(out).size).toBe(0);
    });

    it('Windows (plate-forme simulée) : appareil de out différent de celui de son dossier (autre volume) : refus même si le chemin réel est conforme', () => {
      const d = fresh();
      const source = writeOdt(join(d, 's.odt'));
      const out = join(d, 'copie.odt');
      hook.outPath = out;
      hook.folderDev = d;
      ANON_PLACE.platform = 'win32';
      const r = refusal(() => odtAdapter.anonymizedCopy(source, out));
      expect(r.code).toBe('CONFLICT');
      expect(r.message).toBe(NEUTRAL);
      expect(r.details).toEqual({ target: out, emptyFileMayRemain: true });
      expect(hook.outFd).toBe(-1);
      expect(statSync(out).size).toBe(0);
    });

    // Relance 4 : sous overlayfs (Linux), un fichier rend l'appareil de sa couche et son dossier celui de l'overlay ; sous Linux
    // et macOS, `O_EXCL` refuse déjà tout lien au dernier élément : le contrôle d'appareil n'y est pas fait (faux refus sinon).
    it.each([
      ['linux', 'linux' as NodeJS.Platform | undefined],
      ['darwin', 'darwin' as NodeJS.Platform | undefined],
      ['plate-forme du processus (Linux ici)', undefined],
    ])('hors Windows (%s) : appareil du dossier différent de celui du fichier (overlayfs) : copie faite, aucun refus, descripteur fermé', (_nom, platform) => {
      if (platform === undefined && process.platform === 'win32') return;
      const d = fresh();
      const dirty = writeOdt(join(d, 'm.odt'), { meta: identifyingMeta() });
      const clean = writeOdt(join(d, 's.odt'));
      hook.folderDev = d;
      if (platform !== undefined) ANON_PLACE.platform = platform;
      for (const [source, name] of [[clean, 'a.odt'], [dirty, 'b.odt']] as const) {
        const out = join(d, name);
        hook.outPath = out;
        odtAdapter.anonymizedCopy(source, out);
        expect(hook.outFd).toBe(-1);
        expect(statSync(out).size).toBeGreaterThan(0);
      }
      expect(odtAdapter.inspect(join(d, 'b.odt')).identifying).toEqual([]);
    });

    // D-232 (quatrième revue, ORCH) : sans réglage, c'est la plate-forme du processus qui décide ; processus Windows simulé
    // le temps de l'essai (propriété du processus, jamais une variable d'environnement) : le contrôle d'appareil est fait.
    it('plate-forme du processus Windows, sans réglage : appareil du dossier différent : refus, descripteur fermé', () => {
      const d = fresh();
      const source = writeOdt(join(d, 's.odt'));
      const out = join(d, 'copie.odt');
      hook.folderDev = d;
      hook.outPath = out;
      ANON_PLACE.platform = undefined;
      const real = Object.getOwnPropertyDescriptor(process, 'platform')!;
      Object.defineProperty(process, 'platform', { ...real, value: 'win32' });
      let r: ReturnType<typeof refusal>;
      try {
        r = refusal(() => odtAdapter.anonymizedCopy(source, out));
      } finally {
        Object.defineProperty(process, 'platform', real);
      }
      expect(Object.getOwnPropertyDescriptor(process, 'platform')).toEqual(real);
      expect(r.code).toBe('CONFLICT');
      expect(r.message).toBe(NEUTRAL);
      expect(hook.outFd).toBe(-1);
    });

    it('écart d’appareil au recoupement (relevé lstat et descripteur ouvert sur deux appareils) : refus, descripteur fermé', () => {
      const d = fresh();
      const source = writeOdt(join(d, 's.odt'));
      const out = join(d, 'copie.odt');
      hook.outPath = out;
      hook.outDevSkew = true;
      const r = refusal(() => odtAdapter.anonymizedCopy(source, out));
      expect(r.code).toBe('CONFLICT');
      expect(r.message).toBe(NEUTRAL);
      expect(hook.outFd).toBe(-1);
    });

    describe('dossier de out lui-même lié ou illisible : jamais un faux refus (Windows simulé : seul cas où l’appareil du dossier est relevé)', () => {
      const shm = '/dev/shm';
      const otherDevice = process.platform === 'linux' && existsSync(shm) && statSync(shm).dev !== statSync(root).dev;
      const where = otherDevice ? `/dev/shm (appareil ${statSync(shm).dev}, différent de celui du dossier de travail)` : 'un dossier du même appareil (aucun autre appareil accessible ici : l’essai ne départage pas stat de lstat)';

      it.skipIf(linkRefusal !== null).each([
        ['plate-forme du processus', undefined],
        ['Windows simulé', 'win32' as NodeJS.Platform],
      ])(`dossier de out = lien symbolique vers ${where} (%s) : copie faite dans les deux branches${IGNORE}`, (_nom, platform) => {
        const d = fresh();
        const real = otherDevice ? mkdtempSync(join(shm, 'd231-wx-')) : fresh();
        const link = join(d, 'lien');
        symlinkSync(real, link, 'dir');
        try {
          if (platform !== undefined) ANON_PLACE.platform = platform;
          const clean = writeOdt(join(d, 's.odt'));
          const dirty = writeOdt(join(d, 'm.odt'), { meta: identifyingMeta() });
          for (const [source, name] of [[clean, 'a.odt'], [dirty, 'b.odt']] as const) {
            const out = join(link, name);
            hook.outPath = out;
            odtAdapter.anonymizedCopy(source, out);
            expect(hook.outFd).toBe(-1);
            expect(statSync(join(real, name)).size).toBeGreaterThan(0);
          }
          expect(odtAdapter.inspect(join(real, 'b.odt')).identifying).toEqual([]);
        } finally {
          unlinkSync(link);
          if (otherDevice) removeTreeSync(real);
        }
      });

      it('dossier de out illisible (statSync lève EACCES) : le chemin réel décide, copie faite dans les deux branches', () => {
        const d = fresh();
        const clean = writeOdt(join(d, 's.odt'));
        const dirty = writeOdt(join(d, 'm.odt'), { meta: identifyingMeta() });
        ANON_PLACE.platform = 'win32';
        hook.folderUnreadable = d;
        for (const [source, name] of [[clean, 'a.odt'], [dirty, 'b.odt']] as const) {
          const out = join(d, name);
          hook.outPath = out;
          odtAdapter.anonymizedCopy(source, out);
          expect(hook.outFd).toBe(-1);
          expect(statSync(out).size).toBeGreaterThan(0);
        }
      });
    });

    it('chemin réel conforme à la casse près : accepté sous Windows (platform simulée), refusé ailleurs ; chemin réel illisible : jamais un faux refus', () => {
      const d = fresh();
      const source = writeOdt(join(d, 's.odt'));
      ANON_PLACE.realpath = (path) => (path.endsWith('copie.odt') ? realpathSync.native(path).toUpperCase() : realpathSync.native(path));
      ANON_PLACE.platform = 'win32';
      odtAdapter.anonymizedCopy(source, join(d, 'a', 'copie.odt'));
      expect(statSync(join(d, 'a', 'copie.odt')).size).toBeGreaterThan(0);
      ANON_PLACE.platform = 'linux';
      expect(() => odtAdapter.anonymizedCopy(source, join(d, 'b', 'copie.odt'))).toThrowError(expect.objectContaining({ code: 'CONFLICT' }));
      ANON_PLACE.realpath = () => {
        throw Object.assign(new Error('EACCES'), { code: 'EACCES' });
      };
      odtAdapter.anonymizedCopy(source, join(d, 'c', 'copie.odt'));
      expect(statSync(join(d, 'c', 'copie.odt')).size).toBeGreaterThan(0);
    });

    // Windows réel seulement (recette ciblée) : vraie jonction vers le chemin de volume d'un fichier absent, posée à la place
    // de `out` (chemin de volume, que Node suit). Calqué sur le cas (5) de `d229-copies-sans-lien-r2.test.ts`. Sans chemin de
    // volume ou sans jonction possible : ignoré avec son motif. Non éprouvé sous Windows.
    it.runIf(process.platform === 'win32')('Windows : jonction vers un chemin de volume à la place de out : CONFLICT, aucun octet écrit hors du dossier', (ctx) => {
      const d = fresh();
      const source = writeOdt(join(d, 's.odt'), { meta: identifyingMeta() });
      const outside = join(d, 'hors-espace');
      mkdirSync(outside);
      const lettre = outside.slice(0, 3);
      const vol = spawnSync('mountvol', [lettre, '/L'], { encoding: 'utf8' }).stdout?.trim() ?? '';
      if (!/^\\\\\?\\Volume\{[0-9a-fA-F-]+\}\\$/.test(vol)) ctx.skip(`chemin de volume de ${lettre} introuvable (mountvol : « ${vol.slice(0, 80)} »)`);
      const out = join(d, 'copie.odt');
      const target = join(outside, 'absente.bin');
      const mk = spawnSync('cmd', ['/d', '/c', 'mklink', '/J', out, vol + target.slice(3)], { encoding: 'utf8' });
      if (mk.status !== 0) ctx.skip(`jonction vers un chemin de volume impossible sur ce poste (mklink : ${`${mk.stdout}${mk.stderr}`.trim().slice(0, 120)})`);
      try {
        // Prémisse : Node suit la jonction (comme le cas (5) de d229-copies-sans-lien-r2) ; si `lstat` la voyait comme un lien,
        // le relevé préalable la refuserait avant l'ouverture et l'essai n'éprouverait pas le contrôle de place.
        expect(lstatSync(out, { throwIfNoEntry: false })?.isSymbolicLink(), 'prémisse fausse : lstat de Node voit la jonction comme un lien symbolique : le refus viendrait du relevé préalable, non du contrôle de place ; l’essai n’éprouve pas ce qu’il annonce').not.toBe(true);
        const r = refusal(() => odtAdapter.anonymizedCopy(source, out));
        const created = existsSync(target);
        // Hypothèse CREATE_NEW à confirmer par la recette : le fichier vide à la cible de la jonction a-t-il été créé ?
        const note = created ? 'absente.bin a été créé (CREATE_NEW a suivi la jonction : fichier vide à la cible)' : 'absente.bin n’a pas été créé (CREATE_NEW n’a pas suivi la jonction)';
        console.info(`[d231-paquet-wx Windows réel] ${note}`);
        expect(r.code, `${note} ; message : ${r.message}`).toBe('CONFLICT');
        // Le refus vient du contrôle de place (refus après ouverture), non du relevé préalable ni d'EEXIST (`occupied`).
        expect(r.details, `refus venu d’ailleurs que du contrôle de place (texte : « ${r.message} ») ; ${note}`).toMatchObject({ emptyFileMayRemain: true });
        expect(r.message, note).toBe(NEUTRAL);
        expect(readdirSync(outside).filter((f) => f !== 'absente.bin'), note).toEqual([]);
        expect(created ? statSync(target).size : 0, note).toBe(0);
      } finally {
        // `rmdir` retire la jonction elle-même, jamais le contenu de sa cible.
        spawnSync('cmd', ['/d', '/c', 'rmdir', out], { encoding: 'utf8' });
      }
    });
  });

  describe('retrait impossible du dossier privé', () => {
    const leftover = (): string[] => readdirSync(system).filter((f) => f.startsWith('project-os-anon-'));
    afterEach(() => {
      // Le dossier resté (simulé) est retiré ici, le double ne refusant plus.
      hook.rmdirBusy = false;
      for (const f of leftover()) removeTreeSync(join(system, f));
    });

    it('copie faite et rendue, trace [documents:nettoyage] (dossier, copie du modèle, « supprimez-le ») sans dire « faite »', () => {
      const d = fresh();
      const source = writeOdt(join(d, 's.odt'), { meta: identifyingMeta() });
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      try {
        hook.rmdirBusy = true;
        const removed = odtAdapter.anonymizedCopy(source, join(d, 'copie.odt'));
        expect(removed.length).toBeGreaterThan(0);
        expect(odtAdapter.inspect(join(d, 'copie.odt')).identifying).toEqual([]);
        expect(leftover()).toHaveLength(1);
        expect(warn).toHaveBeenCalledTimes(1);
        const message = String(warn.mock.calls[0]![0]);
        expect(message).toContain('[documents:nettoyage] Le dossier temporaire de la copie anonymisée n’a pas pu être supprimé');
        expect(message).toContain(join(system, leftover()[0]!));
        expect(message).toContain('contient une copie du modèle');
        expect(message).toContain('supprimez-le');
        expect(message).not.toContain('faite');
      } finally {
        warn.mockRestore();
      }
    });

    it('erreur d’origine inchangée : l’échec de l’écriture reste celui rendu, la trace est émise', () => {
      const d = fresh();
      const source = writeOdt(join(d, 's.odt'), { meta: identifyingMeta() });
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      try {
        hook.rmdirBusy = true;
        const boom = new Error('écriture impossible');
        expect(() =>
          anonymizedCopy(source, join(d, 'b.odt'), odtEntries(source), () => {
            throw boom;
          }),
        ).toThrow(boom);
        expect(warn).toHaveBeenCalledTimes(1);
        const message = String(warn.mock.calls[0]![0]);
        expect(message).toContain('[documents:nettoyage] Le dossier temporaire de la copie anonymisée n’a pas pu être supprimé');
        expect(message).toContain('contient une copie du modèle');
        // La trace est émise aussi sur un échec : elle ne dit jamais que la copie est faite.
        expect(message).not.toContain('faite');
        expect(existsSync(join(d, 'b.odt'))).toBe(false);
      } finally {
        warn.mockRestore();
      }
    });
  });

  it.each([
    ['odt', 'm.odt'],
    ['fodt', 'm.fodt'],
  ] as const)('dossier du système plein à l’écriture du résultat intermédiaire (%s) : INTERNAL qui le nomme, rien copié, rien laissé', (kind, name) => {
    const d = fresh();
    const dirty = kind === 'odt' ? writeOdt(join(d, name), { meta: identifyingMeta() }) : writeFlat(join(d, name), { meta: identifyingMeta() });
    const adapter = kind === 'odt' ? odtAdapter : fodtAdapter;
    hook.failAnonWrite = true;
    let message = '';
    try {
      adapter.anonymizedCopy(dirty, join(d, `copie.${kind}`));
    } catch (e) {
      expect((e as { code?: unknown }).code).toBe('INTERNAL');
      message = (e as Error).message;
    }
    expect(message).toContain('Le dossier temporaire du système est inutilisable ou plein');
    expect(message).toContain(system);
    expect(existsSync(join(d, `copie.${kind}`))).toBe(false);
    expect(readdirSync(system)).toEqual([]);
  });

  it('une erreur d’écriture intermédiaire qui n’est pas un PosError reste intacte (pas renommée en dossier du système plein)', () => {
    const d = fresh();
    const source = writeOdt(join(d, 's.odt'), { meta: identifyingMeta() });
    const boom = new Error('écriture impossible');
    expect(() =>
      anonymizedCopy(source, join(d, 'b.odt'), odtEntries(source), () => {
        throw boom;
      }),
    ).toThrow(boom);
  });

  it('dossier temporaire du système inutilisable (mkdtemp échoue) : INTERNAL clair qui le nomme, rien copié ; « rien à retirer » n’en dépend pas', () => {
    const d = fresh();
    const clean = writeOdt(join(d, 's.odt'));
    const dirty = writeOdt(join(d, 'm.odt'), { meta: identifyingMeta() });
    writeFileSync(join(d, 'pas-un-dossier'), 'x');
    const unusable = join(d, 'pas-un-dossier', 'tmp');
    for (const v of VARS) process.env[v] = unusable;
    let message = '';
    try {
      odtAdapter.anonymizedCopy(dirty, join(d, 'copie.odt'));
    } catch (e) {
      expect((e as { code?: unknown }).code).toBe('INTERNAL');
      message = (e as Error).message;
    }
    expect(message).toContain('Le dossier temporaire du système est inutilisable ou plein');
    expect(message).toContain(unusable);
    expect(existsSync(join(d, 'copie.odt'))).toBe(false);
    odtAdapter.anonymizedCopy(clean, join(d, 'propre.odt'));
    expect(existsSync(join(d, 'propre.odt'))).toBe(true);
  });
});

/**
 * Relance 4 : VRAI overlayfs (Linux). Couche basse sur /dev/shm (tmpfs), couche haute sur le disque du dossier d'essai, options par
 * défaut (xino désactivé) : un dossier rend l'appareil de l'overlay, un fichier créé dedans celui de sa couche. Avant la
 * relance 4, la comparaison d'appareil refusait toute copie saine (CONFLICT, fichier vide laissé). Le montage est fait dans un
 * espace de noms de montage privé (`unshare --mount`, ou `--user --map-root-user` sans droits d'administrateur), comme
 * tests/integration/files-remove-tree-montage-reel.test.ts : il disparaît avec le processus enfant. L'enfant exécute le vrai
 * `anonymizedCopy` (regroupé par esbuild). Poste sans `unshare`, sans droit de montage ou dont l'overlay ne rend pas d'écart
 * d'appareil : essai ignoré avec son motif, rien n'est prouvé.
 */
describe.skipIf(process.platform !== 'linux')('anonymizedCopy : vrai overlayfs (Linux, espace de noms de montage privé)', () => {
  const dir = mkdtempSync(join(root, 'overlay-'));
  const script = join(dir, 'essai.cjs');
  // Couche basse créée au début du bloc, jamais à la collecte (D-232 : une exécution filtrée qui ne joue aucun essai du bloc ne
  // lance pas son afterAll et laissait un dossier dans /dev/shm).
  let lower = '';
  beforeAll(() => {
    lower = existsSync('/dev/shm') ? mkdtempSync(join('/dev/shm', 'd231-wx-lower-')) : '';
  });
  afterAll(() => {
    if (lower) removeTreeSync(lower);
    // D-232 (quatrième revue, ORCH) : le noyau crée « travail/work » en mode 000 ; sans droits d'administrateur (espace de noms
    // utilisateur), sa lecture est refusée : droits rendus avant le retrait général du dossier d'essai (sinon EACCES).
    try {
      chmodSync(join(dir, 'travail', 'work'), 0o700);
    } catch {
      /* absent (montage non fait) : rien à rendre */
    }
  });

  type Report = { folderDev: string; files: { name: string; dev: string | null; size: number | null; error: { code: string | null; message: string } | null }[] };

  beforeAll(() => {
    const entry = join(dir, 'entree.ts');
    writeFileSync(
      entry,
      `import { existsSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { odtAdapter } from ${JSON.stringify(resolve('src/backend/modules/documents/odt.ts'))};
const [clean, dirty, mount] = process.argv.slice(2);
const folder = join(mount, 'dossier');
mkdirSync(folder);
const report = { folderDev: String(statSync(folder).dev), files: [] };
for (const [source, name] of [[clean, 'a.odt'], [dirty, 'b.odt']]) {
  const out = join(folder, name);
  let error = null;
  try { odtAdapter.anonymizedCopy(source, out); } catch (e) { error = { code: e.code ?? null, message: String(e.message) }; }
  report.files.push({ name, dev: existsSync(out) ? String(statSync(out).dev) : null, size: existsSync(out) ? statSync(out).size : null, error });
}
console.log(JSON.stringify(report));
`,
    );
    buildSync({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', outfile: script, logLevel: 'error', external: ['electron'] });
  });

  /** Overlay monté dans un espace de noms privé, puis la copie ; `null` si le poste refuse le montage (motif en second). */
  function inOverlay(clean: string, dirty: string): [Report | null, string] {
    if (!lower) return [null, '/dev/shm absent (aucune couche basse sur un autre système de fichiers)'];
    const upper = join(dir, 'haute');
    const work = join(dir, 'travail');
    const mount = join(dir, 'overlay');
    for (const p of [upper, work, mount]) mkdirSync(p, { recursive: true });
    const asRoot = process.getuid?.() === 0;
    const mountCmd = 'mount -t overlay overlay -o "lowerdir=$2,upperdir=$3,workdir=$4" "$1" || mount -t overlay overlay -o "lowerdir=$2,upperdir=$3,workdir=$4,userxattr" "$1" || exit 77';
    const args = [...(asRoot ? [] : ['--user', '--map-root-user']), '--mount', '--propagation', 'private', '--', 'sh', '-c', `${mountCmd}; echo MONTAGE_PRET; exec "$5" "$6" "$7" "$8" "$1"`, 'sh', mount, lower, upper, work, process.execPath, script, clean, dirty];
    const r = spawnSync('unshare', args, { encoding: 'utf8', timeout: 60_000, killSignal: 'SIGKILL' });
    if (r.error) return [null, `unshare indisponible (${(r.error as NodeJS.ErrnoException).code ?? r.error.message})`];
    const lines = (r.stdout ?? '').trim().split('\n');
    if (lines[0] !== 'MONTAGE_PRET') return [null, `montage overlay refusé par le poste (statut ${r.status}) : ${(r.stderr ?? '').trim().slice(0, 300)}`];
    expect(r.status, `essai enfant : ${r.stderr}`).toBe(0);
    return [JSON.parse(lines.at(-1)!) as Report, ''];
  }

  it('dossier sur l’overlay (appareil de l’overlay), fichier créé dedans (appareil de sa couche) : copie faite dans les deux branches, aucun refus', (context) => {
    const d = fresh();
    const clean = writeOdt(join(d, 's.odt'));
    const dirty = writeOdt(join(d, 'm.odt'), { meta: identifyingMeta() });
    const [report, reason] = inOverlay(clean, dirty);
    if (!report) {
      context.skip(`Montage overlay impossible sur ce poste (${reason}) : essai réel non exécuté, rien n’est prouvé`);
      return;
    }
    const skew = report.files.some((f) => f.dev !== null && f.dev !== report.folderDev);
    if (!skew) {
      context.skip(`Cet overlay ne rend pas d’écart d’appareil entre le dossier (${report.folderDev}) et ses fichiers (${report.files.map((f) => f.dev).join(', ')}) : rien n’est prouvé`);
      return;
    }
    expect(report.files.map((f) => f.error)).toEqual([null, null]);
    expect(report.files.every((f) => (f.size ?? 0) > 0)).toBe(true);
  });
});

describe('appelants réels : importTemplate et exportTemplateFile (nom long non latin)', () => {
  let env: TestEnv;
  let app: BackendApp;
  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  });
  afterEach(() => env.cleanup());

  it('import par défaut (retrait des métadonnées) d’un fichier au nom de 196 octets : modèle enregistré sans métadonnées, source intacte', async () => {
    const source = writeOdt(join(env.root, `${'я'.repeat(96)}.odt`), { meta: identifyingMeta() });
    const before = readFileSync(source);
    const t = await app.call('documents.importTemplate', { sourcePath: source, name: 'Nom long' });
    expect(odtAdapter.inspect(t.versions[0]!.absolutePath).identifying).toEqual([]);
    expect(t.versions[0]!.notices.join(' ')).toMatch(/Métadonnées identifiantes retirées/);
    expect(readFileSync(source).equals(before)).toBe(true);
    expect(readdirSync(join(app.requireSession().info.directory, 'files'), { recursive: true }).filter((f) => String(f).includes('.anon'))).toEqual([]);
  });

  it('export anonymisé vers un nom de 199 octets : copie sans métadonnées ; cible déjà présente refusée par l’aide d’export (CONFLICT de prepareExportTarget, avant tout appel à l’adaptateur)', async () => {
    const source = writeOdt(join(env.root, 'modele.odt'), { meta: identifyingMeta() });
    const t = await app.call('documents.importTemplate', { sourcePath: source, name: 'À exporter', metadata: 'keep' });
    const target = join(env.root, `${'模'.repeat(65)}.odt`);
    expect(Buffer.byteLength(`${'模'.repeat(65)}.odt`)).toBe(199);
    const out = await app.call('documents.exportTemplateFile', { versionId: t.versions[0]!.id, targetPath: target, anonymize: true });
    expect(out.removed.length).toBeGreaterThan(0);
    expect(odtAdapter.inspect(target).identifying).toEqual([]);
    await expect(app.call('documents.exportTemplateFile', { versionId: t.versions[0]!.id, targetPath: target, anonymize: true })).rejects.toMatchObject({ code: 'CONFLICT' });
  });
});
