/**
 * Chantier L, relance 1 de la mission 3 (revue du moment C, `docs/chantiers/controle/revues/2026-09-29-moment-C-mission3-L.md`) :
 * M3-L-1 (écriture d'un paquet : aucun fichier voisin touché), M3-L-2 et M3-L-3 (aucun caractère interdit par XML 1.0
 * dans un fichier produit : génération de chaque format ; U+000B et U+000C écrits comme le saut de ligne du format),
 * M3-L-5 (fichier sans macros renommé en variante avec macros : refus expliqué).
 */
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { adapterFor } from '../../src/backend/modules/documents/adapters';
import { writeEntries } from '../../src/backend/modules/documents/package';
import type { RenderModel } from '../../src/core/documents/wordml';
import { escapeXml, hasXml10ForbiddenChar, parseXml, xmlLineText } from '../../src/core/documents/xml';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { zipEntries } from '../fixtures/formats/odf-builder';

const dir = mkdtempSync(join(tmpdir(), 'formats-m3r1-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const f = (name: string) => join(dir, name);

function errorOf(fn: () => unknown): (Error & { code?: string; details?: { detail?: string } }) | undefined {
  try {
    fn();
  } catch (e) {
    return e as Error & { code?: string; details?: { detail?: string } };
  }
  return undefined;
}

/** Valeur piégée : saut de ligne manuel (U+000B), contrôle U+0001, saut de page (U+000C), non-caractère U+FFFE, moitié de paire isolée. */
const TRAPPED = 'avant\u000Bmanuel\u0001x\u000Cpage￾y\uD800z';

function modelFor(slots: { slot: string; kind: string; columns?: string[] }[]): RenderModel {
  const m: RenderModel = { scalars: {}, lists: {} };
  for (const s of slots) {
    if (s.kind === 'list') m.lists[s.slot] = { label: s.slot, rows: [{ key: 'L-1', cells: Object.fromEntries((s.columns ?? []).map((c) => [c, { text: `${c} ${TRAPPED}`, label: c }])) }] };
    else m.scalars[s.slot] = { text: `${s.slot} ${TRAPPED}`, label: s.slot };
  }
  return m;
}

/** Parties XML d'un fichier produit (paquet) ou le fichier lui-même (document à plat). */
function xmlParts(file: string): { name: string; text: string }[] {
  try {
    return zipEntries(file)
      .filter((e) => /\.(xml|rels)$/i.test(e.name))
      .map((e) => ({ name: e.name, text: e.data.toString('utf8') }));
  } catch {
    return [{ name: file, text: readFileSync(file, 'utf8') }];
  }
}

describe('M3-L-2 : encodage XML 1.0 unique', () => {
  it('escapeXml retire les caractères interdits (U+000B, U+000C → espace) ; xmlLineText en fait des fins de ligne ; détecteur strict', () => {
    expect(escapeXml(TRAPPED)).toBe('avant manuelx pageyz');
    expect(xmlLineText(TRAPPED)).toBe('avant\nmanuelx\npageyz');
    expect(escapeXml('a\u{1F600}b')).toBe('a\u{1F600}b');
    expect(hasXml10ForbiddenChar('<a>x\u0001</a>')).toBe(true);
    expect(hasXml10ForbiddenChar('<a>&#x1;</a>')).toBe(true);
    expect(hasXml10ForbiddenChar('<a>&#11;</a>')).toBe(true);
    expect(hasXml10ForbiddenChar('<a>&#x9;&#10;\t\né\u{1F600}</a>')).toBe(false);
  });
});

describe('M3-L-3 : aucun fichier produit n’est mal formé (génération de chaque format)', () => {
  const BREAK: Record<string, RegExp> = { docx: /<w:br\/>/, docm: /<w:br\/>/, odt: /<text:line-break\/>/, fodt: /<text:line-break\/>/, ods: /<text:line-break\/>/, fods: /<text:line-break\/>/, odp: /<text:line-break\/>/, fodp: /<text:line-break\/>/, pptx: /<a:br>|<a:br\/>/, xlsx: /_x000B_|_x000C_/ };
  it.each([
    ['texte/note.docx', 'docx'],
    ['texte/note.docm', 'docm'],
    ['texte/note.odt', 'odt'],
    ['texte/note.fodt', 'fodt'],
    ['tableur/note.ods', 'ods'],
    ['tableur/note.fods', 'fods'],
    ['tableur/note.xlsx', 'xlsx'],
    ['presentation/note.odp', 'odp'],
    ['presentation/note.fodp', 'fodp'],
    ['presentation/note.pptx', 'pptx'],
  ])('%s : valeurs piégées ; chaque partie XML sans caractère interdit, analysée ; saut de ligne du format', (source, format) => {
    const file = join(CORPUS_DIR, source);
    const adapter = adapterFor(file);
    const out = f(`gen-${format}${adapter.outputExtension}`);
    adapter.render(file, modelFor(adapter.inspect(file).slots), out);
    const parts = xmlParts(out);
    for (const p of parts) {
      expect(hasXml10ForbiddenChar(p.text), p.name).toBe(false);
      expect(() => parseXml(p.text.replace(/^﻿/, '')), p.name).not.toThrow();
    }
    expect(parts.some((p) => BREAK[format]!.test(p.text))).toBe(true);
    // Relu par le produit : exploitable.
    expect(adapter.inspect(out).slots).toEqual([]);
  });
});

describe('M3-L-1 : écriture d’un paquet sans toucher aux fichiers voisins', () => {
  it('un « .part » de l’utilisateur à côté de la cible est conservé ; dossier absent créé ; aucun temporaire laissé', () => {
    const target = f('sortie.zip');
    writeFileSync(`${target}.part`, 'à moi');
    writeEntries(target, [{ name: 'a.txt', data: Buffer.from('x') }]);
    expect(readFileSync(`${target}.part`, 'utf8')).toBe('à moi');
    expect(zipEntries(target).map((e) => e.name)).toEqual(['a.txt']);
    const nested = f('absent/encore/sortie.zip');
    writeEntries(nested, [{ name: 'b.txt', data: Buffer.from('y') }]);
    expect(existsSync(nested)).toBe(true);
    expect(existsSync(`${nested}.part`)).toBe(false);
  });

  it('génération (paquet) : le « .part » voisin du document produit est conservé', () => {
    const file = join(CORPUS_DIR, 'texte/note.odt');
    const adapter = adapterFor(file);
    const out = f('voisin.odt');
    writeFileSync(`${out}.part`, 'brouillon de l’utilisateur');
    adapter.render(file, modelFor(adapter.inspect(file).slots), out);
    expect(readFileSync(`${out}.part`, 'utf8')).toBe('brouillon de l’utilisateur');
  });
});

describe('M3-L-5 : fichier sans macros renommé en variante avec macros', () => {
  it.each([
    ['texte/note.docx', '.docm', 'sans macros garde l’extension .docx'],
    ['texte/note.dotx', '.dotm', 'sans macros garde l’extension .docx'],
    ['tableur/note.xlsx', '.xlsm', 'sans macros garde l’extension .xlsx'],
    ['presentation/note.pptx', '.pptm', 'sans macros garde l’extension .pptx'],
  ])('%s renommé en %s : refus expliqué, jamais un fichier produit sous une extension qui ne correspond pas à son type', (source, ext, message) => {
    const renamed = f(`renomme${ext}`);
    copyFileSync(join(CORPUS_DIR, source), renamed);
    expect(errorOf(() => adapterFor(renamed).inspect(renamed))).toMatchObject({ code: 'VALIDATION', details: { detail: expect.stringContaining(message) } });
  });

  it('témoin : les vraies variantes avec macros restent acceptées', () => {
    for (const source of ['texte/note.docm', 'texte/note.dotm', 'tableur/note.xlsm', 'tableur/note.xltm', 'presentation/note.pptm', 'presentation/note.potm']) {
      const file = join(CORPUS_DIR, source);
      expect(adapterFor(file).inspect(file).activeContent.length, source).toBeGreaterThan(0);
    }
  });
});
