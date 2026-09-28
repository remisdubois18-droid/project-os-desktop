/**
 * Chantier L, lot FMT-0 — banc des formats : chaque fichier exploitable du corpus (`tests/fixtures/formats/`) passe par
 * les quatre opérations de son adaptateur, avec une vérification de la fidélité déclarée. Les titres portent les
 * marques `formats:<format>:<opération>` citées par la matrice (`docs/formats/MATRICE.md`).
 *
 * Normalisation documentée de la fidélité F3 (génération) : chaque partie est comparée après analyse et
 * resérialisation par `core/documents/xml.ts` (guillemets doubles, éléments vides abrégés) ; les paragraphes qui
 * portent un emplacement (modèle) ou une valeur générée (document) sont remplacés par un repère ; les autres parties du
 * paquet sont comparées octet pour octet, sauf le type du paquet d'un modèle (`.dotx` → `.docx`, `.ott` → `.odt`).
 */
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { adapterFor } from '../../src/backend/modules/documents/adapters';
import type { RenderModel } from '../../src/core/documents/wordml';
import { elements, parseXml, rootElement, serializeNode, type XmlElement, type XmlNode } from '../../src/core/documents/xml';
import { FORMAT_OPERATIONS, proofTag, type FormatOperation } from '../../src/core/formats/types';
import { CORPUS, CORPUS_DIR, NOTE_FIXED_TEXTS, NOTE_SLOTS } from '../fixtures/formats/corpus';
import { zipEntries } from '../fixtures/formats/odf-builder';

const tmp = mkdtempSync(join(tmpdir(), 'formats-bench-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const PARAGRAPHS = new Set(['w:p', 'text:p', 'text:h']);
const TEXT_PARTS = /^(word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml|content\.xml|styles\.xml)$/;
const PACKAGE_TYPE_PARTS = new Set(['[Content_Types].xml', 'mimetype', 'META-INF/manifest.xml']);
const OUTPUT: Record<string, { ext: string; type: RegExp }> = {
  docx: { ext: '.docx', type: /wordprocessingml\.document\.main\+xml/ },
  dotx: { ext: '.docx', type: /wordprocessingml\.document\.main\+xml/ },
  odt: { ext: '.odt', type: /^application\/vnd\.oasis\.opendocument\.text$/ },
  ott: { ext: '.odt', type: /^application\/vnd\.oasis\.opendocument\.text$/ },
};

/** Modèle de rendu complet : chaque valeur présente, une ligne par liste (même nombre de lignes que le modèle). */
function oneRowModel(slots: { slot: string; kind: 'scalar' | 'list'; columns: string[] }[]): RenderModel {
  const model: RenderModel = { scalars: {}, lists: {} };
  for (const s of slots) {
    if (s.kind === 'scalar') model.scalars[s.slot] = { text: `Valeur ${s.slot}`, label: s.slot };
    else model.lists[s.slot] = { label: s.slot, rows: [{ key: 'L-1', cells: Object.fromEntries(s.columns.map((c) => [c, { text: `Cellule ${c}`, label: c }])) }] };
  }
  return model;
}

/** Squelette d'une partie : paragraphes à emplacement ou à valeur générée remplacés par un repère. */
function skeleton(xml: string): string {
  const doc = parseXml(xml);
  const marked = (p: XmlElement) => {
    const s = serializeNode(p);
    return s.includes('{{') || s.includes('"pos:');
  };
  const visit = (e: XmlElement) => {
    e.children = e.children.map((c): XmlNode => (c.type === 'element' && PARAGRAPHS.has(c.name) && marked(c) ? { type: 'element', name: 'PARAGRAPHE-A-EMPLACEMENT', attrs: [], children: [] } : c));
    for (const c of elements(e)) visit(c);
  };
  visit(rootElement(doc));
  return doc.nodes.map(serializeNode).join('');
}

const valid = CORPUS.filter((f) => f.kind === 'valid');

/**
 * Marques des cases prouvées par ce banc, écrites en toutes lettres (le test de la matrice les cherche dans ce
 * fichier) et reprises dans le titre de chaque test ci-dessous.
 */
const TAGS: Record<string, Record<FormatOperation, string>> = {
  docx: { import: 'formats:docx:import', preview: 'formats:docx:preview', generate: 'formats:docx:generate', export: 'formats:docx:export' },
  dotx: { import: 'formats:dotx:import', preview: 'formats:dotx:preview', generate: 'formats:dotx:generate', export: 'formats:dotx:export' },
  odt: { import: 'formats:odt:import', preview: 'formats:odt:preview', generate: 'formats:odt:generate', export: 'formats:odt:export' },
  ott: { import: 'formats:ott:import', preview: 'formats:ott:preview', generate: 'formats:ott:generate', export: 'formats:ott:export' },
};

it('marques du banc : une par format exploitable du corpus et par opération, conformes à `proofTag`', () => {
  expect(Object.keys(TAGS).sort()).toEqual([...new Set(valid.map((f) => f.format))].sort());
  for (const [format, ops] of Object.entries(TAGS)) for (const op of FORMAT_OPERATIONS) expect(ops[op]).toBe(proofTag(format, op));
});

describe.each(valid.map((f) => [f.format, f] as const))('%s — banc du corpus', (format, f) => {
  const file = join(CORPUS_DIR, f.file);
  const adapter = adapterFor(file);

  it(`importer : emplacements, métadonnées identifiantes, aucun contenu actif, aide à la relecture (${TAGS[format]!.import})`, () => {
    const i = adapter.inspect(file);
    expect(i.slots.map((s) => s.slot)).toEqual(NOTE_SLOTS);
    expect(i.problems).toEqual([]);
    expect(i.activeContent).toEqual([]);
    expect(i.identifying.map((x) => x.split(' : ')[0])).toEqual(f.identifying);
    expect(i.review.texts.some((t) => t.text === 'Responsable : […]')).toBe(true);
    // Fidélité F3 à l'import : la copie conservée sans retrait de métadonnées est identique octet pour octet.
    const copy = join(tmp, `import-${f.file.replace('/', '-')}`);
    copyFileSync(file, copy);
    expect(readFileSync(copy).equals(readFileSync(file))).toBe(true);
    expect(adapter.inspect(copy).slots).toEqual(i.slots);
  });

  it(`prévisualiser : texte des paragraphes, valeurs insérées, textes fixes conservés (${TAGS[format]!.preview})`, () => {
    const slots = adapter.inspect(file).slots;
    const { paragraphs, report } = adapter.preview(file, oneRowModel(slots));
    expect(report.missing).toEqual([]);
    expect(report.leftover).toEqual([]);
    const all = paragraphs.join('\n');
    for (const t of NOTE_FIXED_TEXTS) expect(all).toContain(t);
    expect(all).toContain('Valeur objectif');
    expect(all).toContain('Cellule titre');
    expect(all).not.toContain('{{');
  });

  it(`générer : emplacements remplis et relus, tout le reste repris à l’identique après normalisation (${TAGS[format]!.generate})`, () => {
    const slots = adapter.inspect(file).slots;
    const out = join(tmp, `gen-${f.file.replace('/', '-')}${OUTPUT[format]!.ext}`);
    const report = adapter.render(file, oneRowModel(slots), out);
    expect(report.missing).toEqual([]);
    expect(report.unbound).toEqual([]);
    expect(report.leftover).toEqual([]);
    expect(adapter.outputExtension).toBe(OUTPUT[format]!.ext);
    const before = zipEntries(file);
    const after = zipEntries(out);
    expect(after.map((e) => e.name)).toEqual(before.map((e) => e.name));
    for (const b of before) {
      const a = after.find((x) => x.name === b.name)!;
      if (TEXT_PARTS.test(b.name)) expect(skeleton(a.data.toString('utf8')), b.name).toBe(skeleton(b.data.toString('utf8')));
      else if (!PACKAGE_TYPE_PARTS.has(b.name)) expect(a.data.equals(b.data), b.name).toBe(true);
    }
    // Type du paquet produit : document (un modèle produit un document).
    const typePart = after.find((e) => e.name === 'mimetype') ?? after.find((e) => e.name === '[Content_Types].xml')!;
    expect(typePart.data.toString('utf8')).toMatch(OUTPUT[format]!.type);
    expect(typePart.data.toString('utf8')).not.toMatch(/template/);
    if (typePart.name === 'mimetype') {
      // ODF : `mimetype` en tête et non compressé.
      expect(after[0]!.name).toBe('mimetype');
      expect(after[0]!.method).toBe(0);
    }
    // Relecture : chaque valeur générée est retrouvée par son étiquette.
    const read = adapter.read(out);
    expect(read.controls.find((c) => c.tag === 'pos:objectif')?.text).toBe('Valeur objectif');
    expect(read.controls.find((c) => c.tag === 'pos:actions[L-1].titre')?.text).toBe('Cellule titre');
    expect(read.controls.find((c) => c.tag === 'pos:reference')?.text).toBe('Valeur reference');
    expect(read.text).toContain('Valeur date');
    // Le document produit est lui-même exploitable (inspecté sans erreur, sans emplacement restant).
    expect(adapterFor(out).inspect(out).slots).toEqual([]);
  });

  it(`exporter : copie sans métadonnées identifiantes, seules les parties concernées modifiées (${TAGS[format]!.export})`, () => {
    const out = join(tmp, `export-${f.file.replace('/', '-')}`);
    const removed = adapter.anonymizedCopy(file, out);
    expect(removed.map((x) => x.split(' : ')[0])).toEqual(f.identifying);
    expect(adapter.inspect(out).identifying).toEqual([]);
    const before = zipEntries(file);
    const after = zipEntries(out);
    expect(after.map((e) => e.name)).toEqual(before.map((e) => e.name));
    const changed = after.filter((a) => !a.data.equals(before.find((b) => b.name === a.name)!.data)).map((e) => e.name);
    expect(changed.length).toBeGreaterThan(0);
    for (const n of changed) expect(n).toMatch(/^(docProps\/|meta\.xml$)/);
    // Sans rien à retirer : copie à l'identique.
    const again = join(tmp, `export2-${f.file.replace('/', '-')}`);
    expect(adapter.anonymizedCopy(out, again)).toEqual([]);
    expect(readFileSync(again).equals(readFileSync(out))).toBe(true);
  });
});

describe('corpus : contenu actif et refus expliqués', () => {
  it('contenu actif ODF signalé, jamais exécuté : macros Basic, macro à l’ouverture, image liée, objet OLE (formats:odt:import)', () => {
    const macros = adapterFor('x.odt').inspect(join(CORPUS_DIR, 'texte/macros.odt'));
    expect(macros.activeContent.join('\n')).toMatch(/Macros \(Basic\/Standard\/Module1\.xml\)/);
    expect(macros.activeContent.join('\n')).toMatch(/Macro liée à un événement/);
    expect(macros.activeContent.join('\n')).toMatch(/Lien qui lance une macro \(vnd\.sun\.star\.script:Standard\.Module1\.Main/);
    expect(macros.activeContent.join('\n')).not.toMatch(/script-lc\.xml|script-lb\.xml/);
    expect(macros.remarks.filter((r) => r.code === 'active_content')).toHaveLength(macros.activeContent.length);
    const linked = adapterFor('x.odt').inspect(join(CORPUS_DIR, 'texte/lien-externe.odt'));
    expect(linked.activeContent).toEqual([
      'Objet OLE incorporé (./Object 1) : il peut contenir un programme ou un autre fichier.',
      'Ressource externe chargée à l’ouverture (image liée : https://exemple.invalid/logo.png).',
    ]);
  });

  it('refus expliqués : paquet d’un autre type, fichier corrompu (formats:odt:import)', () => {
    const adapter = adapterFor('x.odt');
    expect(() => adapter.inspect(join(CORPUS_DIR, 'texte/tableur.odt'))).toThrow(/n’est pas un texte ODF \(\.odt, \.ott\) exploitable/);
    try {
      adapter.inspect(join(CORPUS_DIR, 'texte/tableur.odt'));
    } catch (e) {
      expect((e as { details?: { detail?: string } }).details?.detail).toMatch(/spreadsheet/);
    }
    expect(() => adapter.inspect(join(CORPUS_DIR, 'texte/corrompu.odt'))).toThrow(/n’est pas un texte ODF/);
  });
});
