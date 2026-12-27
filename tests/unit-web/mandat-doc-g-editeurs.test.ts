/**
 * D-288, tranche Doc-G — éditeurs d'une présentation et d'un classeur reçus, preuves unitaires (rendu statique, fonctions pures,
 * lecture des sources) : seuls les paragraphes et cellules modifiés sont envoyés, jamais un verrouillé ; motif d'un verrouillage
 * montré ; diapositive masquée signalée ; feuille non modifiable dite ; lecture sans champ de saisie ; bandeau des pertes en tête
 * de l'éditeur, avant toute saisie ; gestes de Doc-H (comparer, fusionner) et exports réservés au DOCX ; points d'entrée de la page
 * ouverts au `.pptx` et au `.xlsx`. Les gestes réels se prouvent à l'e2e (`tests/e2e/mandat-doc-g-fichiers-recus.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { NativeSheet, NativeSheetCell, NativeSlide, NativeSlideParagraph } from '../../src/core/contracts/api/documents';
import documentViewSource from '../../src/renderer/features/documents/DocumentView.tsx?raw';
import versionGesturesSource from '../../src/renderer/features/documents/VersionGestures.tsx?raw';
import nativeEditorSource from '../../src/renderer/features/documents/NativeEditor.tsx?raw';
import { cellEdits, cellKey, SheetCellEditor } from '../../src/renderer/features/documents/SheetCellEditor';
import { slideEdits, slideKey, SlideTextEditor } from '../../src/renderer/features/documents/SlideTextEditor';

/**
 * Données telles que `documents.readNative` les rend pour les fichiers de `tests/fixtures/formats/recus-builder.ts` (extrait ; la
 * lecture elle-même est prouvée par `tests/unit/mandat-doc-g-pptx.test.ts` et `mandat-doc-g-xlsx.test.ts`). Écrites ici : la
 * configuration de l'interface ne charge aucun module du processus principal.
 */
const S1 = 'ppt/slides/slide1.xml';
const para = (part: string, paragraph: number, text: string, extra: Partial<NativeSlideParagraph> = {}): NativeSlideParagraph => ({ part, paragraph, text, title: false, cell: null, locked: null, ...extra });
const slides: NativeSlide[] = [
  {
    number: 1,
    part: S1,
    hidden: false,
    paragraphs: [
      para(S1, 0, 'Lancement du portail', { title: true }),
      para(S1, 1, 'Objectif : ouvrir le portail aux agents'),
      para(S1, 2, 'Budget validé', { locked: 'mise en forme différente selon les passages' }),
      para(S1, 3, 'Ligne une\nLigne deux'),
      para(S1, 5, '1', { locked: 'champ calculé (numéro de diapositive, date)' }),
    ],
    notes: [para('ppt/notesSlides/notesSlide2.xml', 0, 'Rappeler la date de mise en service'), para('ppt/notesSlides/notesSlide2.xml', 1, 'Remercier Claire')],
  },
  {
    number: 2,
    part: 'ppt/slides/slide2.xml',
    hidden: false,
    paragraphs: [
      para('ppt/slides/slide2.xml', 0, 'Avancement des lots', { title: true }),
      para('ppt/slides/slide2.xml', 1, 'Lot', { cell: { table: 0, row: 0, col: 0 } }),
      para('ppt/slides/slide2.xml', 2, 'Avancement', { cell: { table: 0, row: 0, col: 1 } }),
      para('ppt/slides/slide2.xml', 3, 'Recette', { cell: { table: 0, row: 1, col: 0 } }),
      para('ppt/slides/slide2.xml', 4, '40 %', { cell: { table: 0, row: 1, col: 1 } }),
      para('ppt/slides/slide2.xml', 6, '', { cell: { table: 0, row: 2, col: 1 }, locked: 'cellule couverte par une fusion' }),
    ],
    notes: [],
  },
  { number: 3, part: 'ppt/slides/slide3.xml', hidden: true, paragraphs: [para('ppt/slides/slide3.xml', 0, 'Diapositive de réserve', { title: true })], notes: [] },
];
const cell = (ref: string, text: string, kind: NativeSheetCell['kind'], locked: string | null = null): NativeSheetCell => ({ ref, text, kind, locked });
const COMPUTED = 'cellule calculée (formule) : son résultat est recalculé par le tableur';
const sheets: NativeSheet[] = [
  {
    name: 'Suivi',
    locked: null,
    columns: 4,
    rows: [
      { line: 1, cells: [cell('A1', 'Tâche', 'text', 'en-tête d’un objet « Tableau »'), cell('B1', 'Charge', 'text', 'en-tête d’un objet « Tableau »'), cell('C1', 'Échéance', 'text', 'en-tête d’un objet « Tableau »'), cell('D1', 'Total', 'text', 'en-tête d’un objet « Tableau »')] },
      { line: 2, cells: [cell('A2', 'Recette', 'text'), cell('B2', '12,5', 'number'), cell('C2', '15/03/2026', 'date'), cell('D2', '33,5', 'number', COMPUTED)] },
    ],
  },
  { name: 'Budget', locked: null, columns: 2, rows: [{ line: 1, cells: [cell('A1', 'Montant', 'text'), cell('B1', '1200', 'number')] }] },
  { name: 'Protégée', locked: 'feuille protégée', columns: 0, rows: [] },
  { name: 'Paramètres', locked: 'feuille masquée', columns: 0, rows: [] },
];
const noop = () => undefined;
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

describe('présentation', () => {
  const title = slides[0]!.paragraphs[0]!;
  const mixed = slides[0]!.paragraphs.find((p) => p.locked !== null)!;
  const note = slides[0]!.notes[1]!;

  it('slideEdits : seuls les paragraphes modifiés, jamais un verrouillé, dans l’ordre', () => {
    const draft = { [slideKey(note)]: 'Remercier Claire et Marie', [slideKey(title)]: 'Ouverture', [slideKey(mixed)]: 'tentative', [slideKey(slides[0]!.paragraphs[1]!)]: slides[0]!.paragraphs[1]!.text };
    expect(slideEdits(slides, draft)).toEqual([
      { part: 'ppt/slides/slide1.xml', paragraph: title.paragraph, text: 'Ouverture' },
      { part: 'ppt/notesSlides/notesSlide2.xml', paragraph: note.paragraph, text: 'Remercier Claire et Marie' },
    ]);
    expect(slideEdits(slides, {})).toEqual([]);
  });

  it('en saisie : titre, cellules du tableau et notes nommés ; verrouillé montré avec son motif, sans champ ; diapositive masquée signalée', () => {
    const html = renderToStaticMarkup(createElement(SlideTextEditor, { slides, draft: { [slideKey(title)]: 'Ouverture' }, editing: true, onChange: noop }));
    expect(html).toMatch(/aria-label="Titre de la diapositive 1"[^>]*value="Ouverture"/);
    expect(html).toMatch(/aria-label="Tableau 1 de la diapositive 2, ligne 2, colonne 2"[^>]*value="40 %"/);
    expect(html).toMatch(/aria-label="Notes de la diapositive 1, paragraphe 2"[^>]*value="Remercier Claire"/);
    // Saut de ligne : zone de texte.
    expect(html).toMatch(/<textarea aria-label="Diapositive 1, paragraphe 3"[^>]*>Ligne une\nLigne deux<\/textarea>/);
    const text = plain(html);
    expect(text).toContain('Budget validé — verrouillé : mise en forme différente selon les passages');
    expect(text).toContain('verrouillé : champ calculé (numéro de diapositive, date)');
    expect(text).toContain('verrouillé : cellule couverte par une fusion');
    expect(text).toMatch(/Diapositive 3 masquée/);
    expect(text).not.toMatch(/\(s\)/);
  });

  it('en lecture : aucun champ de saisie', () => {
    const html = renderToStaticMarkup(createElement(SlideTextEditor, { slides, draft: {}, editing: false, onChange: noop }));
    expect(html).not.toMatch(/<input|<textarea/);
    expect(plain(html)).toContain('Lancement du portail');
  });
});

describe('classeur', () => {
  it('cellEdits : seules les cellules modifiées, jamais une verrouillée', () => {
    const draft = { [cellKey('Suivi', 'B2')]: '14,25', [cellKey('Suivi', 'D2')]: '0', [cellKey('Suivi', 'A2')]: 'Recette', [cellKey('Budget', 'B1')]: '1 300' };
    expect(cellEdits(sheets, draft)).toEqual([
      { sheet: 'Suivi', ref: 'B2', value: '14,25' },
      { sheet: 'Budget', ref: 'B1', value: '1 300' },
    ]);
  });

  it('grille : cellule modifiable nommée ; cellule calculée verrouillée avec son motif ; feuilles protégée et masquée dites', () => {
    const html = renderToStaticMarkup(createElement(SheetCellEditor, { sheets, draft: {}, editing: true, onChange: noop }));
    expect(html).toContain('aria-label="Feuille « Suivi », cellule B2"');
    expect(html).toContain('value="12,5"');
    expect(html).toContain('title="Cellule D2 verrouillée : cellule calculée (formule) : son résultat est recalculé par le tableur"');
    expect(html).not.toContain('aria-label="Feuille « Suivi », cellule D2"');
    const text = plain(html);
    expect(text).toContain('D2 : cellule calculée (formule)');
    expect(text).toContain('Non modifiable ici : feuille protégée.');
    expect(text).toContain('Non modifiable ici : feuille masquée.');
    expect(text).toMatch(/\d+ cellules verrouillées/);
    expect(text).not.toMatch(/\(s\)/);
    expect(renderToStaticMarkup(createElement(SheetCellEditor, { sheets, draft: {}, editing: false, onChange: noop }))).not.toContain('<input');
    // Relance 1 : accord au singulier.
    const one: NativeSheet[] = [{ name: 'Seule', locked: null, columns: 2, rows: [{ line: 1, cells: [cell('A1', 'x', 'text'), cell('B1', '3', 'number', COMPUTED)] }] }];
    expect(plain(renderToStaticMarkup(createElement(SheetCellEditor, { sheets: one, draft: {}, editing: true, onChange: noop })))).toContain('1 cellule verrouillée (gardée telle quelle)');
  });
});

describe('aiguillage et points d’entrée (sources)', () => {
  it('bandeau des pertes en tête, avant la barre d’actions et toute saisie ; Doc-H, données et exports réservés au DOCX', () => {
    const body = nativeEditorSource.slice(nativeEditorSource.indexOf('function NativeEditorBody'));
    const losses = body.indexOf('<NativeLosses');
    expect(losses).toBeGreaterThan(0);
    expect(losses).toBeLessThan(body.indexOf('documents-toolbar'));
    expect(losses).toBeLessThan(body.indexOf('data-testid="native-edit"'));
    expect(body).toMatch(/\{!office && \(\s*<Button[\s\S]{0,160}?data-testid="native-merge-open"/);
    expect(body).toContain('{editing && !office && (');
    // D-715 : le menu sert aussi à la première version et à l'écriture (« Garder comme modèle… ») ; la comparaison, en lecture dès la deuxième.
    expect(body).toContain('{!office && doc.editable && (editing || !previous) ? (');
    expect(body).toMatch(/\.\.\.\(doc\.version > 1 && !editing\s*\? \[\s*\{\s*key: 'compare'/);
    expect(body).toContain('{!editing && !office && doc.editable && (');
    // Un seul enregistrement : `documents.saveNativeVersion`, appelé une fois dans le corps de l'éditeur.
    expect(body.match(/call\('documents\.saveNativeVersion'/g)).toHaveLength(1);
  });

  it('« Modifier dans Project OS » et « Lire dans Project OS » : aussi pour une version .pptx ou .xlsx intacte', () => {
    expect(documentViewSource).toContain('const NATIVE_EDITABLE = /\\.(docx|pptx|xlsx)$/i;');
    expect(documentViewSource).toContain('const nativeAllowed = !!latest?.intact && NATIVE_EDITABLE.test(latest.fileName);');
    expect(documentViewSource).toContain('native={NATIVE_EDITABLE.test(v.fileName)}');
    expect(versionGesturesSource).toContain('if (v.intact && native) read.push(');
    // Relance 1 : juste après la génération d'un livrable .pptx ou .xlsx, « Modifier dans Project OS » reste offert.
    expect(documentViewSource).toContain('{nativeAllowed && !(nativeShown && (!nativeShown.versionId || nativeShown.versionId === latest?.id)) && (');
    expect(nativeEditorSource).toContain('Avant de modifier dans Project OS : ce qui ne se modifie pas ici ou n’est pas gardé');
    // Ouverture d'office d'un livrable tout juste généré (Doc-B3) : réservée au document Word.
    expect(documentViewSource).toContain('openedAtFirst.current ??= nativeAllowed && /\\.docx$/i.test(latest!.fileName);');
    expect(documentViewSource).toContain('(!native.auto || openedAtFirst.current)');
  });
});
