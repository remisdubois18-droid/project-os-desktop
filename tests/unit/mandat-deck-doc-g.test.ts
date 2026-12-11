/**
 * D-288, tranche deck-doc-g (vague 9 ; L2bis-B7, B10, voie courte ; T-PPTX sur un fichier produit par Project OS).
 *
 * Hypothèse à vérifier (consigne § 1) : les repères FMT-PPTX du diaporama **généré** verrouillent-ils ses paragraphes dans
 * l'éditeur Doc-G ? Ces essais lisent le paquet de l'écrivain du produit (`buildDeck`, celui de « Diffuser… » en PPTX,
 * `report.exportDeck`) par l'adaptateur des fichiers reçus (`readNativeSlides`, `editNativeSlides`) : aucun repère, aucun
 * paragraphe verrouillé ; titre, puce, notes et cellule se réécrivent ; les parties non touchées restent identiques à l'octet.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { editNativeSlides, nativePresentationEntries, readNativeSlides } from '../../src/backend/modules/documents/pptx';
import { packageBytes } from '../../src/backend/modules/documents/package';
import { PPTX_MARKER_CHARS, valueMarkers } from '../../src/core/documents/pptx-divergence';
import { buildDeck, type DeckSlide } from '../../src/core/presentations/deck-build';
import { SLIDE_LOSSES } from '../../src/core/presentations/slide-text';

/** Diaporama d'un point tel que le produit l'écrit : titre, KPI daté, puces, tableau, décisions, notes de l'orateur. */
const SLIDES: DeckSlide[] = [
  { kind: 'title', title: 'PRJ-01 — Portail des agents', subtitle: 'Point d’avancement du 03/12/2026', notes: 'Accueillir le comité\nRappeler la date de mise en service' },
  { kind: 'kpi', title: 'Avancement', value: '62', unit: '%', measuredOn: '2026-12-03', source: 'Point d’avancement' },
  { kind: 'bullets', title: 'Faits marquants', items: ['Recette du lot 1 terminée', 'Formation planifiée avec Claire'] },
  { kind: 'table', title: 'Jalons', columns: ['Jalon', 'Échéance', 'État'], rows: [['Recette', '15/12/2026', 'En cours'], ['Mise en service', '12/01/2027', '']], notes: 'Insister sur la recette' },
  { kind: 'decision', title: 'Décisions', decisions: [{ id: 'd1', ref: 'DEC-1', label: 'Retenir la recette en deux lots', status: 'Validée', date: '2026-11-20', decider: 'Marie Martin' }] },
];

const dir = mkdtempSync(join(tmpdir(), 'deck-doc-g-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** Fichier `.pptx` comme l'écrit `report.exportDeck` (même ordre des parties), relu par l'adaptateur des fichiers reçus. */
function producedEntries(slides: readonly DeckSlide[] = SLIDES) {
  const file = join(dir, `comite-${Math.random().toString(16).slice(2)}.pptx`);
  writeFileSync(file, packageBytes(buildDeck(slides).map((p) => ({ name: p.name, data: Buffer.from(p.text, 'utf8') }))));
  return nativePresentationEntries(file);
}

describe('hypothèse : repères FMT-PPTX dans le diaporama produit', () => {
  it('aucun repère de relecture dans aucune partie du paquet produit', () => {
    for (const p of buildDeck(SLIDES)) expect(PPTX_MARKER_CHARS.test(p.text), p.name).toBe(false);
  });

  it('une donnée du point qui porte des caractères de repère (valeur collée d’une présentation repérée) n’en garde aucun : rien de verrouillé', () => {
    const [open, close] = valueMarkers('pos:projet', 'abcdef012345');
    const pasted: DeckSlide[] = [
      { kind: 'bullets', title: `Météo ${open}Portail${close}`, items: ['Comité de juin \u{E007B}', `${open}Recette${close} terminée`], notes: `Données du point${close}` },
      { kind: 'table', title: 'Retards', columns: ['Réf.', 'Titre'], rows: [['A-1', `Relancer${open}`]] },
    ];
    for (const p of buildDeck(pasted)) expect(PPTX_MARKER_CHARS.test(p.text), p.name).toBe(false);
    const { slides } = readNativeSlides(producedEntries(pasted));
    const all = slides.flatMap((s) => [...s.paragraphs, ...s.notes]);
    expect(all.filter((p) => p.locked !== null)).toEqual([]);
    expect(all.map((p) => p.text)).toEqual(['Météo Portail', 'Comité de juin', 'Recette terminée', 'Données du point', 'Retards', 'Réf.', 'Titre', 'A-1', 'Relancer']);
  });

  it('aucun paragraphe verrouillé : diapositives, cellules et notes sont modifiables ; seules les pertes communes sont dites', () => {
    const { slides, losses } = readNativeSlides(producedEntries());
    expect(slides).toHaveLength(5);
    const all = slides.flatMap((s) => [...s.paragraphs, ...s.notes]);
    expect(all.filter((p) => p.locked !== null)).toEqual([]);
    expect(losses).toEqual([...SLIDE_LOSSES]);
    expect(slides[0]!.paragraphs.map((p) => p.text)).toEqual(['PRJ-01 — Portail des agents', 'Point d’avancement du 03/12/2026']);
    expect(slides[0]!.notes.map((p) => p.text)).toEqual(['Accueillir le comité', 'Rappeler la date de mise en service']);
    expect(slides[3]!.paragraphs.filter((p) => p.cell).map((p) => [p.text, p.cell])).toEqual([
      ['Jalon', { table: 0, row: 0, col: 0 }],
      ['Échéance', { table: 0, row: 0, col: 1 }],
      ['État', { table: 0, row: 0, col: 2 }],
      ['Recette', { table: 0, row: 1, col: 0 }],
      ['15/12/2026', { table: 0, row: 1, col: 1 }],
      ['En cours', { table: 0, row: 1, col: 2 }],
      ['Mise en service', { table: 0, row: 2, col: 0 }],
      ['12/01/2027', { table: 0, row: 2, col: 1 }],
      ['', { table: 0, row: 2, col: 2 }],
    ]);
  });
});

describe('correction dans Project OS d’un diaporama produit (geste de Claire)', () => {
  it('texte, notes et cellule réécrits ; mise en forme du produit gardée ; autres parties identiques à l’octet ; relu ensuite', () => {
    const entries = producedEntries();
    const { slides } = readNativeSlides(entries);
    const bullet = slides[2]!.paragraphs.find((p) => p.text === 'Formation planifiée avec Claire')!;
    const cell = slides[3]!.paragraphs.find((p) => p.cell?.row === 2 && p.cell.col === 2)!;
    const note = slides[0]!.notes[1]!;
    const out = editNativeSlides(entries, [
      { part: slides[2]!.part, paragraph: bullet.paragraph, text: 'Formation planifiée avec Claire et Marie Martin' },
      { part: slides[3]!.part, paragraph: cell.paragraph, text: 'À lancer' },
      { part: note.part, paragraph: note.paragraph, text: 'Rappeler la date : 12 janvier' },
    ]);
    expect(out.map((e) => e.name)).toEqual(entries.map((e) => e.name));
    const changed = out.filter((e, i) => !e.data.equals(entries[i]!.data)).map((e) => e.name);
    expect(changed.sort()).toEqual(['ppt/notesSlides/notesSlide1.xml', 'ppt/slides/slide3.xml', 'ppt/slides/slide4.xml']);
    const again = readNativeSlides(out).slides;
    expect(again[2]!.paragraphs.map((p) => p.text)).toContain('Formation planifiée avec Claire et Marie Martin');
    expect(again[3]!.paragraphs.find((p) => p.cell?.row === 2 && p.cell.col === 2)!.text).toBe('À lancer');
    expect(again[0]!.notes.map((p) => p.text)).toEqual(['Accueillir le comité', 'Rappeler la date : 12 janvier']);
    expect([...again.flatMap((s) => [...s.paragraphs, ...s.notes])].filter((p) => p.locked !== null)).toEqual([]);
    // Puce, police et taille du produit gardées (ce que lit PowerPoint) ; seule la marque d'orthographe tombe.
    const slide3 = out.find((e) => e.name === 'ppt/slides/slide3.xml')!.data.toString('utf8');
    expect(slide3).toContain('<a:buChar char="•"/></a:pPr><a:r><a:rPr lang="fr-FR" sz="1800"><a:latin typeface="Arial"/><a:cs typeface="Arial"/></a:rPr><a:t>Formation planifiée avec Claire et Marie Martin</a:t></a:r>');
  });

  it('un titre se corrige aussi ; une saisie sur plusieurs lignes devient des sauts de ligne', () => {
    const entries = producedEntries();
    const { slides } = readNativeSlides(entries);
    const out = editNativeSlides(entries, [{ part: slides[1]!.part, paragraph: slides[1]!.paragraphs[0]!.paragraph, text: 'Avancement\nau 3 décembre' }]);
    expect(readNativeSlides(out).slides[1]!.paragraphs[0]!.text).toBe('Avancement\nau 3 décembre');
  });
});
