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
 * Non éprouvé sous Windows : la plate-forme n'intervient pas dans le code essayé (aucun drapeau à simuler) ; la
 * création exclusive y est celle de `CREATE_NEW`, hypothèse non exécutée. Les essais à lien exigent le droit d'en créer.
 */
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { fodtAdapter, odtAdapter } from '../../src/backend/modules/documents/odt';
import { anonymizedCopy, writeEntries } from '../../src/backend/modules/documents/package';
import { removeTreeSync } from '../../src/backend/util/files';
import { IDENTIFYING_PROPS, writeDocx } from '../fixtures/documents/docx-builder';
import { writeFlat } from '../fixtures/formats/flat-builder';
import { identifyingMeta, writeOdt, zipEntries } from '../fixtures/formats/odf-builder';

/** Crochet d'essai : appelé après chaque lecture par `readFileSync` du module (course rendue déterministe). */
const hook = vi.hoisted(() => ({ afterRead: null as null | ((path: string) => void), failDescriptorWrite: false }));
vi.mock('node:fs', async (original) => {
  const actual = await original<typeof import('node:fs')>();
  return {
    ...actual,
    readFileSync: ((...args: Parameters<typeof actual.readFileSync>) => {
      const result = actual.readFileSync(...args);
      if (hook.afterRead) hook.afterRead(String(args[0]));
      return result;
    }) as typeof actual.readFileSync,
    // Écriture par descripteur refusée (disque plein) : la copie déjà créée en création exclusive ne doit pas rester.
    writeFileSync: ((...args: Parameters<typeof actual.writeFileSync>) => {
      if (hook.failDescriptorWrite && typeof args[0] === 'number') throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' });
      return actual.writeFileSync(...args);
    }) as typeof actual.writeFileSync,
  };
});

const root = mkdtempSync(join(tmpdir(), 'd231-paquet-wx-'));
afterAll(() => removeTreeSync(root));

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

const leftovers = (d: string): string[] => readdirSync(d).filter((f) => f.includes('.anon') || f.includes('tmp'));

describe('anonymizedCopy : out en création exclusive', () => {
  it.each(CASES)('cas sain, %s : copie créée, résultat inchangé, aucun fichier voisin laissé', (_nom, make) => {
    const d = fresh();
    const c = make(d);
    const removed = c.adapter.anonymizedCopy(c.source, c.out);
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
    hook.afterRead = null;
    hook.failDescriptorWrite = false;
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

  it('écriture de la copie refusée après sa création (disque plein) : aucune copie partielle laissée, erreur d’origine rendue', () => {
    const d = fresh();
    const clean = writeOdt(join(d, 's.odt'));
    const dirty = writeOdt(join(d, 'm.odt'), { meta: identifyingMeta() });
    hook.failDescriptorWrite = true;
    expect(() => odtAdapter.anonymizedCopy(clean, join(d, 'a.odt'))).toThrowError(expect.objectContaining({ code: 'ENOSPC' }));
    // `writeFileAtomic` du résultat intermédiaire passe aussi par un descripteur : l'échec vient donc de cette écriture.
    expect(() => odtAdapter.anonymizedCopy(dirty, join(d, 'b.odt'))).toThrowError(expect.objectContaining({ code: 'INTERNAL' }));
    expect(existsSync(join(d, 'a.odt'))).toBe(false);
    expect(existsSync(join(d, 'b.odt'))).toBe(false);
    expect(readdirSync(system)).toEqual([]);
  });

  it('erreur autre qu’EEXIST : jamais rendue en CONFLICT (dossier de out absent, ou parent qui est un fichier)', () => {
    const d = fresh();
    const clean = writeOdt(join(d, 's.odt'));
    const dirty = writeOdt(join(d, 'm.odt'), { meta: identifyingMeta() });
    writeFileSync(join(d, 'fichier'), 'x');
    const code = (run: () => unknown): string => {
      try {
        run();
      } catch (e) {
        return String((e as { code?: unknown }).code);
      }
      return 'aucune erreur';
    };
    // Rien à retirer : erreur système brute, comme avant.
    expect(code(() => odtAdapter.anonymizedCopy(clean, join(d, 'absent', 'copie.odt')))).toBe('ENOENT');
    expect(code(() => odtAdapter.anonymizedCopy(clean, join(d, 'fichier', 'copie.odt')))).toBe('ENOTDIR');
    // Métadonnées retirées : refus INTERNAL qui dit que l'écriture a échoué (comme `writeFileAtomic`), jamais CONFLICT.
    for (const out of [join(d, 'absent', 'copie.odt'), join(d, 'fichier', 'copie.odt')]) {
      expect(code(() => odtAdapter.anonymizedCopy(dirty, out))).toBe('INTERNAL');
      expect(() => odtAdapter.anonymizedCopy(dirty, out)).toThrow('Le fichier n’a pas pu être écrit à cet emplacement.');
    }
    expect(readdirSync(system)).toEqual([]);
  });
});
