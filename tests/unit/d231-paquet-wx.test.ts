/**
 * D231-PAQUET-WX (constat m6 de la revue de D229-COPIES-SANS-LIEN, même règle que la décision D-226 point 8, option a) :
 * `anonymizedCopy` (`documents/package.ts`) écrit `out` en création exclusive dans toutes ses branches (rien à retirer,
 * métadonnées retirées, ODT à plat). Un lien posé à la place de `out` (avec ou sans cible) n'est jamais suivi : refus
 * `CONFLICT`, le fichier visé reste intact, rien n'est créé à la cible d'un lien pendant.
 *
 * La course est rendue déterministe par l'appel direct de l'adaptateur avec un `out` déjà remplacé par un lien : la
 * fonction ne retire jamais `out` elle-même (ses appelants le font, ou le créent dans un dossier neuf).
 * Non éprouvé sous Windows : la plate-forme n'intervient pas dans le code essayé (aucun drapeau à simuler) ; la
 * création exclusive y est celle de `CREATE_NEW`, hypothèse non exécutée.
 */
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { odtAdapter } from '../../src/backend/modules/documents/odt';
import { removeTreeSync } from '../../src/backend/util/files';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { identifyingMeta, writeOdt } from '../fixtures/formats/odf-builder';

const root = mkdtempSync(join(tmpdir(), 'd231-paquet-wx-'));
afterAll(() => removeTreeSync(root));
let n = 0;
const fresh = (): string => {
  const d = join(root, `c${++n}`);
  mkdirSync(d);
  return d;
};

const CASES = [
  ['docx, rien à retirer', (d: string) => ({ adapter: docxAdapter, ext: 'docx', source: writeDocx(join(d, 's.docx')), out: join(d, 'copie.docx'), removed: false })],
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
    expect(readdirSync(d).sort()).toEqual([`copie.${c.ext}`, `s.${c.ext}`]);
    // Rejouer sur une copie déjà présente : refus, octets de la copie conservés.
    const before = readFileSync(c.out);
    expect(() => c.adapter.anonymizedCopy(c.source, c.out)).toThrowError(expect.objectContaining({ code: 'CONFLICT' }));
    expect(readFileSync(c.out).equals(before)).toBe(true);
  });

  it.each(CASES)('lien vers un fichier hors de l’espace à la place de out, %s : refus, fichier visé intact', (_nom, make) => {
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

  it.each(CASES)('lien sans cible à la place de out, %s : refus, rien créé à la cible', (_nom, make) => {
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
    const c = CASES[1][1](d);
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
