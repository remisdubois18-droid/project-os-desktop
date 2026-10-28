/**
 * Mission 4 de L, FMT-5 : texte enrichi (`.rtf`), moteur natif (`core/documents/rtf.ts`, adaptateur
 * `backend/modules/documents/rtf.ts`). Banc du format : import, aperçu, génération (tout le reste de la source repris
 * octet pour octet), export anonymisé ; cas limites (emplacement coupé, champ, liste hors tableau, encodages, `\bin`,
 * imbrication, contenu actif, budget du rendu).
 */
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { adapterFor } from '../../src/backend/modules/documents/adapters';
import { inspectRtf, MAX_RTF_DEPTH, parseRtf, renderRtf, rtfEscape, rtfParagraphTexts } from '../../src/core/documents/rtf';
import { RenderBudget, summarizeInspection, type RenderModel } from '../../src/core/documents/wordml';
import { CORPUS, CORPUS_DIR, NOTE_SLOTS } from '../fixtures/formats/corpus';
import { rtfDocument, writeRtf } from '../fixtures/formats/rtf-builder';

const dir = mkdtempSync(join(tmpdir(), 'formats-rtf-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const f = (name: string) => join(dir, name);
const NOTE = join(CORPUS_DIR, 'texte/note.rtf');
const adapter = adapterFor(NOTE);

function errorOf(fn: () => unknown): (Error & { code?: string }) | undefined {
  try {
    fn();
  } catch (e) {
    return e as Error & { code?: string };
  }
  return undefined;
}

const parse = (rtf: string) => parseRtf(Buffer.from(rtf, 'latin1'));
const problemsOf = (rtf: string) => summarizeInspection(inspectRtf(parse(rtf))).problems.map((p) => p.message);
const doc = (body: string) => `{\\rtf1\\ansi\\ansicpg1252\\deff0{\\fonttbl{\\f0 Arial;}}${body}}`;

function model(): RenderModel {
  return {
    scalars: Object.fromEntries(NOTE_SLOTS.filter((s) => s !== 'actions').map((s) => [s, { text: `Valeur ${s} é`, label: s }])),
    lists: { actions: { label: 'Actions', rows: [{ key: 'A-1', cells: { ref: { text: 'A-1', label: 'Réf.' }, titre: { text: 'Recenser {les} besoins', label: 'Action' }, echeance: { text: '15/10', label: 'Échéance' } } }, { key: 'A-2', cells: { ref: { text: 'A-2', label: 'Réf.' }, titre: { text: 'Rédiger', label: 'Action' }, echeance: { text: null, label: 'Échéance' } } }] } },
  };
}

describe('texte enrichi (.rtf) — banc du corpus', () => {
  it('importer : emplacements de la note, métadonnées identifiantes, image, aucun contenu actif, aide à la relecture (formats:rtf:import)', () => {
    expect(adapter.format).toBe('rtf');
    const i = adapter.inspect(NOTE);
    expect(i.slots.map((s) => s.slot)).toEqual(NOTE_SLOTS);
    expect(i.slots.find((s) => s.slot === 'actions')).toMatchObject({ kind: 'list', columns: ['echeance', 'ref', 'titre'] });
    expect(i.problems).toEqual([]);
    expect(i.identifying).toEqual(['Auteur : Camille Martin', 'Dernière modification par : Dominique Durand', 'Responsable : Alex Leroy', 'Société : Exemple SA']);
    expect(i.activeContent).toEqual([]);
    expect(i.remarks.map((r) => r.code)).toEqual(['identifying_metadata', 'images']);
    expect(i.review.images).toEqual([{ name: 'image 1', bytes: expect.any(Number) }]);
    expect([...new Set(i.review.texts.map((t) => t.part))]).toEqual(['Corps du document', 'En-têtes et pieds de page']);
    // Accents (\\'hh), tiret long (\\uN avec repli), accolades et barre oblique échappées.
    expect(i.review.texts.some((t) => t.text.includes('accolades { } et barre \\ oblique.'))).toBe(true);
  });

  it('prévisualiser : texte des paragraphes du corps, valeurs insérées, liste répétée, textes fixes conservés (formats:rtf:preview)', () => {
    const r = adapter.preview(NOTE, model());
    const text = r.paragraphs.join('\n');
    expect(text).toContain('Note — Valeur projet é');
    expect(text).toContain('Objectif : Valeur objectif é');
    expect(text).toContain('Rédacteur : Valeur redacteur é — statut Valeur statut é');
    expect(text).toContain('Recenser {les} besoins');
    expect(text).toContain('[Valeur absente : Échéance]');
    expect(text).toContain('Généré le Valeur date é.');
    expect(r.paragraphs.filter((p) => p === 'A-1' || p === 'A-2')).toEqual(['A-1', 'A-2']);
    expect(r.report.missing).toEqual([{ slot: 'actions', rowKey: 'A-2', column: 'echeance', label: 'Échéance' }]);
    expect(r.report.leftover).toEqual([]);
  });

  it('générer : emplacements remplis et relus par leurs signets ; tout le reste de la source repris octet pour octet (formats:rtf:generate)', () => {
    const out = f('genere.rtf');
    const report = adapter.render(NOTE, model(), out);
    expect(report.leftover).toEqual([]);
    const read = adapter.read(out);
    const values = Object.fromEntries(read.controls.map((c) => [c.tag, c.text]));
    expect(values).toMatchObject({ 'pos:projet': 'Valeur projet é', 'pos:reference': 'Valeur reference é', 'pos:actions[A-1].titre': 'Recenser {les} besoins', 'pos:actions[A-2].echeance': null });
    expect(read.text).toContain('Généré le Valeur date é.');
    // F3 : hors des emplacements et de la ligne répétée, la source est identique au modèle.
    const source = readFileSync(NOTE, 'latin1');
    const produced = readFileSync(out, 'latin1');
    const tpl = parseRtf(readFileSync(NOTE));
    const listRow = tpl.rows[1]!;
    expect(produced.startsWith(source.slice(0, source.indexOf('\\{\\{reference')))).toBe(true);
    expect(produced.endsWith(source.slice(source.indexOf('\\{\\{date\\}\\}') + '\\{\\{date\\}\\}'.length))).toBe(true);
    expect(produced).toContain(source.slice(tpl.rows[0]!.start, tpl.rows[0]!.end));
    // La ligne de liste est répétée deux fois, mise en forme comprise.
    const rowHead = source.slice(listRow.start, listRow.start + 60);
    expect(produced.split(rowHead).length - 1).toBe(2 * (source.split(rowHead).length - 1));
    // La mise en forme contenue dans l'emplacement {{objectif}} (\\b … \\b0) est gardée après la valeur.
    expect(produced).toMatch(/\{\\\*\\bkmkend pos:objectif\}\\b \\b0 /);
    // Relu : aucun emplacement brut, document exploitable.
    expect(adapter.inspect(out).slots).toEqual([]);
  });

  it('exporter : copie sans les métadonnées identifiantes du bloc \\info, rien d’autre de modifié (formats:rtf:export)', () => {
    const out = f('anonyme.rtf');
    const removed = adapter.anonymizedCopy(NOTE, out);
    expect(removed.map((x) => x.split(' : ')[0])).toEqual(CORPUS.find((c) => c.file === 'texte/note.rtf')!.identifying);
    const copy = readFileSync(out, 'latin1');
    expect(copy).not.toMatch(/Camille|Dominique|Alex Leroy|Exemple SA/);
    expect(copy).toContain('{\\title Note de cadrage}');
    expect(adapter.inspect(out).identifying).toEqual([]);
    const source = readFileSync(NOTE, 'latin1');
    expect(copy.length).toBeLessThan(source.length);
    expect(copy.slice(copy.indexOf('\\paperw'))).toBe(source.slice(source.indexOf('\\paperw')));
  });
});

describe('texte enrichi : contenu actif et refus expliqués (formats:rtf:import)', () => {
  it('objet incorporé, objet lié et champ INCLUDEPICTURE signalés, jamais exécutés', () => {
    const entry = CORPUS.find((c) => c.file === 'texte/objet.rtf')!;
    const i = adapter.inspect(join(CORPUS_DIR, entry.file));
    expect(i.activeContent).toEqual(entry.activeContent);
    expect(i.remarks.filter((r) => r.code === 'active_content')).toHaveLength(3);
  });

  it('refus expliqués : pas un RTF, groupe non fermé, imbrication excessive, accolade sans groupe', () => {
    const cases: [string, RegExp][] = [
      ['<html>pas du RTF</html>', /il ne commence pas par « \{\\rtf »/],
      ['{\\rtf1 {\\b gras', /groupe non fermé en fin de fichier/],
      [`{\\rtf1 ${'{'.repeat(MAX_RTF_DEPTH + 1)}x${'}'.repeat(MAX_RTF_DEPTH + 1)}}`, /imbrication de plus de 256 groupes/],
      ['{\\rtf1 x}}', /accolade fermante sans groupe ouvert/],
    ];
    for (const [text, re] of cases) {
      const e = errorOf(() => parse(text));
      expect(e, text.slice(0, 20)).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Ce fichier n’est pas un texte enrichi \(\.rtf\) exploitable : /) });
      expect(e!.message).toMatch(re);
    }
    expect(errorOf(() => adapter.inspect(f('absent.rtf')))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('emplacement réparti sur deux groupes (remplaçable), dans un résultat de champ, liste hors tableau, deux listes sur une ligne : problèmes signalés', () => {
    // Emplacement réparti sur deux groupes (mise en forme différente, forme qu'écrit LibreOffice) : remplaçable ; la
    // valeur prend la mise en forme du début, la structure (accolades, mots de contrôle) est gardée après elle.
    const split = parse(doc('\\pard Nom : {\\{\\{pro}{\\b jet\\}\\}} suite\\par'));
    expect(summarizeInspection(inspectRtf(split)).problems).toEqual([]);
    const done = renderRtf(split, { scalars: { projet: { text: 'Refonte', label: 'Projet' } }, lists: {} });
    expect(done.source).toContain('{\\*\\bkmkend pos:projet}}{\\b } suite');
    expect(rtfParagraphTexts(parse(done.source))).toEqual(['Nom : Refonte suite']);
    expect(problemsOf(doc('\\pard {\\field{\\*\\fldinst HYPERLINK "http://x"}{\\fldrslt \\{\\{lien\\}\\}}}\\par'))).toEqual([expect.stringMatching(/^Emplacement non remplaçable : \{\{lien\}\} \(champ\)/)]);
    expect(problemsOf(doc('\\pard \\{\\{actions.titre\\}\\}\\par'))).toEqual(['La liste « actions » doit être placée dans une ligne de tableau ({{actions.colonne}}).']);
    expect(problemsOf(doc('\\trowd\\cellx1000\\cellx2000\\pard\\intbl \\{\\{a.x\\}\\}\\cell \\{\\{b.y\\}\\}\\cell\\row'))).toEqual(['La liste « b » partage une ligne de tableau avec une autre liste : une seule liste par ligne.']);
    expect(problemsOf(doc('\\pard \\{\\{mal-forme\\}\\}\\par'))).toEqual(['Emplacement mal formé : « {{mal-forme}} » (attendu : {{nom}} ou {{liste.colonne}}, lettres (accentuées ou non), chiffres et « _ »).']);
    // Emplacement laissé tel quel au rendu (résultat de champ) : signalé au compte rendu.
    expect(renderRtf(parse(doc('\\pard {\\field{\\*\\fldinst HYPERLINK "http://x"}{\\fldrslt \\{\\{lien\\}\\}}}\\par')), { scalars: {}, lists: {} }).report.leftover).toEqual(['{{lien}}']);
  });
});

describe('texte enrichi : encodages et lecture', () => {
  it('\\uN et repli (\\uc0, \\uc2, négatif), page de code d’une police (\\fcharset204 : cyrillique), \\binN, \\~ et \\_', () => {
    const p = parse(
      '{\\rtf1\\ansi\\ansicpg1252{\\fonttbl{\\f0 Arial;}{\\f1\\fcharset204 Arial Cyr;}}' +
        '\\pard A\\u233?B{\\uc0 C\\u233 D}{\\uc2 E\\u233\\\'e9\\\'e9F}G\\u-3913?H\\par' +
        '\\pard {\\f1 \\\'cf\\\'f0\\\'e8\\\'e2\\\'e5\\\'f2}\\par' +
        '\\pard X{\\*\\bin3 {}x}Y\\~Z\\_W\\par}',
    );
    expect(rtfParagraphTexts(p)).toEqual(['AéBCéDEéFGH', 'Привет', 'XY Z‑W']);
  });

  it('valeur échappée : \\\\, accolades, fin de ligne, tabulation, hors ASCII, caractères de contrôle retirés', () => {
    expect(rtfEscape('a\\b{c}\nd\te é 😀 \u0001x')).toBe('a\\\\b\\{c\\}\\line d\\tab e \\u233? \\u-10179?\\u-8704? x');
    const p = parse(doc(`\\pard ${rtfEscape('a\\b{c}\nd é 😀')}\\par`));
    expect(rtfParagraphTexts(p)).toEqual(['a\\b{c}\nd é 😀']);
  });

  it('en-têtes et notes dans leur zone ; paragraphe de la liste vide : « Aucun élément »', () => {
    const p = parse(doc('{\\header \\pard En-tête\\par}\\pard Corps{\\footnote \\pard Note\\par} suite\\par'));
    expect(p.paragraphs.map((x) => [x.area, p.text.slice(x.start, x.end)])).toEqual([
      ['header', 'En-tête'],
      ['body', 'Corps'],
      ['note', 'Note'],
      ['body', ' suite'],
    ]);
    const table = parse(doc('\\trowd\\cellx1000\\cellx2000\\pard\\intbl \\{\\{a.x\\}\\}\\cell \\{\\{a.y\\}\\}\\cell\\row\\pard Fin\\par'));
    const r = renderRtf(table, { scalars: {}, lists: { a: { label: 'A', rows: [] } } });
    expect(rtfParagraphTexts(parse(r.source))).toEqual(['Aucun élément', '', 'Fin']);
  });
});

describe('texte enrichi : budget du rendu', () => {
  it('liste de 1 000 lignes : refusée par le plan avant construction quand le texte produit dépasse la borne ; 10 lignes : faite', () => {
    const table = parse(doc('\\trowd\\cellx1000\\pard\\intbl \\{\\{a.x\\}\\}\\cell\\row'));
    const rows = (n: number) => ({ scalars: {}, lists: { a: { label: 'A', rows: Array.from({ length: n }, (_, k) => ({ key: `K${k}`, cells: { x: { text: 'v'.repeat(100), label: 'x' } } })) } } });
    expect(errorOf(() => renderRtf(table, rows(1000), new RenderBudget(50_000)))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Rendu impossible : le texte produit dépasserait 50.000 caractères/u) });
    expect(errorOf(() => renderRtf(table, rows(10), new RenderBudget(50_000)))).toBeUndefined();
  });

  it('fichier copié : même lecture (le moteur ne dépend pas du nom)', () => {
    const copy = f('copie.rtf');
    copyFileSync(NOTE, copy);
    expect(adapterFor(copy).inspect(copy).slots.map((s) => s.slot)).toEqual(NOTE_SLOTS);
    expect(writeRtf(f('autre.rtf'), rtfDocument('\\pard Sans emplacement\\par'))).toBeTruthy();
    expect(adapter.inspect(f('autre.rtf')).slots).toEqual([]);
  });
});
